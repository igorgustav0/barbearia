import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseDateOnly, todayDateStr } from "@/lib/booking";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Lists BlockedSlots for a barber. `date` is optional: given, it exact-
 * matches that single day (what the brief's literal
 * `?barberId=...&date=...` signature covers); omitted, it defaults to
 * "upcoming" (today onward, shop-local) so the admin dashboard can show a
 * barber's full list of future blocks without querying one date at a time.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const barberId = searchParams.get("barberId");
  const dateParam = searchParams.get("date");

  if (!barberId) {
    return NextResponse.json({ error: "barberId é obrigatório." }, { status: 400 });
  }
  if (dateParam && !DATE_RE.test(dateParam)) {
    return NextResponse.json({ error: "Data inválida." }, { status: 400 });
  }

  const where: Prisma.BlockedSlotWhereInput = { barberId };
  where.date = dateParam
    ? parseDateOnly(dateParam)
    : { gte: parseDateOnly(todayDateStr()) };

  const blockedSlots = await prisma.blockedSlot.findMany({
    where,
    orderBy: [{ date: "asc" }, { startMinutes: "asc" }],
  });

  return NextResponse.json({ blockedSlots });
}

/**
 * Creates a manual BlockedSlot (e.g. the barber is holding time for a
 * walk-in/ordem-de-chegada customer). This is a plain busy interval — once
 * created, `lib/booking.ts`'s `getBusyIntervals` (already used by
 * `/api/available-slots` and `/api/appointments`) picks it up with no
 * further wiring needed here.
 */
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

  const { barberId, date: dateStr, startMinutes, endMinutes, reason } =
    rawBody as Record<string, unknown>;

  if (
    typeof barberId !== "string" ||
    barberId === "" ||
    typeof dateStr !== "string" ||
    !DATE_RE.test(dateStr) ||
    typeof startMinutes !== "number" ||
    !Number.isInteger(startMinutes) ||
    typeof endMinutes !== "number" ||
    !Number.isInteger(endMinutes) ||
    startMinutes < 0 ||
    endMinutes <= startMinutes ||
    (reason !== undefined && reason !== null && typeof reason !== "string")
  ) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }

  const barber = await prisma.barber.findUnique({ where: { id: barberId } });
  if (!barber) {
    return NextResponse.json({ error: "Barbeiro inválido." }, { status: 400 });
  }

  const trimmedReason = typeof reason === "string" ? reason.trim() : "";

  const blockedSlot = await prisma.blockedSlot.create({
    data: {
      barberId,
      date: parseDateOnly(dateStr),
      startMinutes,
      endMinutes,
      reason: trimmedReason === "" ? null : trimmedReason,
    },
  });

  return NextResponse.json({ id: blockedSlot.id }, { status: 201 });
}
