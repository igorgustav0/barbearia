import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { pickBarberForTantoFaz } from "@/lib/assignBarber";
import {
  computeFreeSlotsForBarber,
  countAppointmentsOnDate,
  isPastDateStr,
  nowMinutesShopLocal,
  parseDateOnly,
  todayDateStr,
} from "@/lib/booking";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CONFLICT_MESSAGE = "Esse horário acabou de ser preenchido, escolha outro.";

/** Thrown inside the Serializable transaction when the slot is no longer free. */
class SlotConflictError extends Error {}

function conflictResponse() {
  return NextResponse.json({ error: CONFLICT_MESSAGE }, { status: 409 });
}

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }

  if (typeof rawBody !== "object" || rawBody === null) {
    return NextResponse.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }

  const { serviceId, barberId, date: dateStr, startMinutes, clientName, clientPhone } =
    rawBody as Record<string, unknown>;

  if (
    typeof serviceId !== "string" ||
    serviceId === "" ||
    typeof barberId !== "string" ||
    barberId === "" ||
    typeof dateStr !== "string" ||
    typeof startMinutes !== "number" ||
    !Number.isInteger(startMinutes) ||
    typeof clientName !== "string" ||
    typeof clientPhone !== "string"
  ) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }

  const trimmedName = clientName.trim();
  const trimmedPhone = clientPhone.trim();
  if (trimmedName === "" || trimmedPhone === "") {
    return NextResponse.json({ error: "Nome e telefone são obrigatórios." }, { status: 400 });
  }

  // A clearly-invalid phone (too short/too long once formatting is
  // stripped) is rejected — the barber needs to actually be able to reach
  // the client on it. 10-13 digits covers Brazilian mobile/landline numbers
  // with or without the country code and with or without the leading 9.
  // The value is still stored exactly as the client typed it.
  const phoneDigits = trimmedPhone.replace(/\D/g, "");
  if (phoneDigits.length < 10 || phoneDigits.length > 13) {
    return NextResponse.json({ error: "Telefone inválido." }, { status: 400 });
  }

  if (!DATE_RE.test(dateStr)) {
    return NextResponse.json({ error: "Data inválida." }, { status: 400 });
  }

  // Compared in shop-local time (America/Sao_Paulo, fixed UTC-3) — comparing
  // raw UTC minutes here would wrongly reject the next ~3 hours of every
  // day's slots as "past".
  const isToday = dateStr === todayDateStr();
  if (isPastDateStr(dateStr) || (isToday && startMinutes < nowMinutesShopLocal())) {
    return NextResponse.json({ error: "Não é possível agendar em um horário passado." }, { status: 400 });
  }

  const service = await prisma.service.findUnique({ where: { id: serviceId } });
  if (!service) {
    return NextResponse.json({ error: "Serviço inválido." }, { status: 400 });
  }

  const dateObj = parseDateOnly(dateStr);
  const dayOfWeek = dateObj.getUTCDay();

  const businessHours = await prisma.businessHours.findUnique({ where: { dayOfWeek } });
  const openMinutes = businessHours?.openMinutes ?? null;
  const closeMinutes = businessHours?.closeMinutes ?? null;
  if (!businessHours || businessHours.closed || openMinutes === null || closeMinutes === null) {
    return NextResponse.json({ error: "Fora do horário de funcionamento." }, { status: 400 });
  }

  const endMinutes = startMinutes + service.durationMinutes;
  if (startMinutes < openMinutes || endMinutes > closeMinutes) {
    return NextResponse.json({ error: "Fora do horário de funcionamento." }, { status: 400 });
  }

  let resolvedBarberId: string;
  let autoAssigned: boolean;

  if (barberId === "ANY") {
    const activeBarbers = await prisma.barber.findMany({ where: { active: true } });

    // Critical: filter to barbers actually free at this exact start time
    // BEFORE picking — picking by appointment count alone would let the
    // system assign a client to a barber who is busy.
    const freeBarberIds: string[] = [];
    for (const barber of activeBarbers) {
      const freeSlots = await computeFreeSlotsForBarber(prisma, {
        barberId: barber.id,
        dateObj,
        openMinutes,
        closeMinutes,
        serviceDurationMinutes: service.durationMinutes,
      });
      if (freeSlots.includes(startMinutes)) {
        freeBarberIds.push(barber.id);
      }
    }

    if (freeBarberIds.length === 0) {
      return conflictResponse();
    }

    const candidates = await Promise.all(
      freeBarberIds.map(async (id) => ({
        barberId: id,
        appointmentCountOnDate: await countAppointmentsOnDate(prisma, id, dateObj),
      })),
    );

    const picked = pickBarberForTantoFaz(candidates);
    if (!picked) {
      return conflictResponse();
    }

    resolvedBarberId = picked;
    autoAssigned = true;
  } else {
    const barber = await prisma.barber.findUnique({ where: { id: barberId } });
    if (!barber || !barber.active) {
      return NextResponse.json({ error: "Barbeiro inválido." }, { status: 400 });
    }
    resolvedBarberId = barberId;
    autoAssigned = false;
  }

  try {
    const appointment = await prisma.$transaction(
      async (tx) => {
        // Re-fetch and recompute inside the transaction, under Serializable
        // isolation, right before inserting. This is what actually closes
        // the double-booking race: a plain read-then-insert at default
        // (Read Committed) isolation would let two concurrent requests each
        // see "free" before either commits.
        const freeSlots = await computeFreeSlotsForBarber(tx, {
          barberId: resolvedBarberId,
          dateObj,
          openMinutes,
          closeMinutes,
          serviceDurationMinutes: service.durationMinutes,
        });

        if (!freeSlots.includes(startMinutes)) {
          throw new SlotConflictError();
        }

        return tx.appointment.create({
          data: {
            barberId: resolvedBarberId,
            serviceId: service.id,
            clientName: trimmedName,
            clientPhone: trimmedPhone,
            date: dateObj,
            startMinutes,
            endMinutes,
            status: "PENDING",
            autoAssigned,
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    return NextResponse.json({ id: appointment.id }, { status: 201 });
  } catch (err) {
    if (err instanceof SlotConflictError) {
      return conflictResponse();
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2034") {
      return conflictResponse();
    }
    throw err;
  }
}
