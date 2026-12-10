import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseDateOnly, todayDateStr } from "@/lib/booking";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Lists this barber's upcoming (today onward, shop-local) days off. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: barberId } = await params;

  const daysOff = await prisma.barberDayOff.findMany({
    where: { barberId, date: { gte: parseDateOnly(todayDateStr()) } },
    orderBy: { date: "asc" },
  });

  return NextResponse.json({ daysOff });
}

/**
 * Marks `date` as a day off for this barber. `lib/booking.ts`'s
 * `isBarberDayOff` (already used by `/api/available-slots`) reads this
 * table directly, so creating the row is all that's needed to empty that
 * barber's slots on that date.
 *
 * A duplicate (same barberId+date, which `@@unique([barberId, date])`
 * enforces) is treated as a no-op, not an error — Prisma's unique-violation
 * code `P2002` is caught and ignored.
 *
 * Regardless of whether the row was newly created or already existed, this
 * also returns that barber's existing PENDING/CONFIRMED appointments on
 * that date as `existingAppointments`, purely as information for the admin
 * UI to show a warning — those rows are never touched, deleted or
 * reassigned here.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: barberId } = await params;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }

  if (typeof rawBody !== "object" || rawBody === null) {
    return NextResponse.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }

  const { date: dateStr } = rawBody as Record<string, unknown>;
  if (typeof dateStr !== "string" || !DATE_RE.test(dateStr)) {
    return NextResponse.json({ error: "Data inválida." }, { status: 400 });
  }

  const barber = await prisma.barber.findUnique({ where: { id: barberId } });
  if (!barber) {
    return NextResponse.json({ error: "Barbeiro não encontrado." }, { status: 400 });
  }

  const dateObj = parseDateOnly(dateStr);

  try {
    await prisma.barberDayOff.create({ data: { barberId, date: dateObj } });
  } catch (err) {
    const isDuplicate = err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
    if (!isDuplicate) throw err;
  }

  const existingAppointments = await prisma.appointment.findMany({
    where: { barberId, date: dateObj, status: { in: ["PENDING", "CONFIRMED"] } },
    include: { service: true },
    orderBy: { startMinutes: "asc" },
  });

  return NextResponse.json({ ok: true, existingAppointments });
}

/** Removes the day-off matching the `date` query param (`YYYY-MM-DD`). This
 * does not affect appointments already on the books for that date. */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: barberId } = await params;
  const { searchParams } = new URL(request.url);
  const dateStr = searchParams.get("date");

  if (!dateStr || !DATE_RE.test(dateStr)) {
    return NextResponse.json({ error: "Data inválida." }, { status: 400 });
  }

  try {
    await prisma.barberDayOff.delete({
      where: { barberId_date: { barberId, date: parseDateOnly(dateStr) } },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
      return NextResponse.json({ error: "Dia de folga não encontrado." }, { status: 404 });
    }
    throw err;
  }
}
