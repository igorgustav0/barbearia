import type { Prisma, PrismaClient } from "@prisma/client";
import { computeAvailableSlots, type BusyInterval } from "@/lib/availability";

/**
 * Shared helpers used by both /api/available-slots and /api/appointments so
 * the two routes can never drift on what counts as "busy" for a barber on a
 * given date. Accepts either the top-level `prisma` client or a `tx` handle
 * from inside `prisma.$transaction(...)`, since the booking route needs to
 * re-run this exact logic inside a Serializable transaction right before
 * inserting.
 */
type Db = PrismaClient | Prisma.TransactionClient;

/** Parses a "YYYY-MM-DD" string into a Date at UTC midnight of that day. */
export function parseDateOnly(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

/** Today's date, as "YYYY-MM-DD", using UTC (consistent with how `date` is stored). */
export function todayDateStr(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Whether `dateStr` ("YYYY-MM-DD") is strictly before today. */
export function isPastDateStr(dateStr: string): boolean {
  return dateStr < todayDateStr();
}

/** Minutes since UTC midnight right now — used to reject past times on today's date. */
export function nowMinutesUTC(): number {
  const now = new Date();
  return now.getUTCHours() * 60 + now.getUTCMinutes();
}

export async function isBarberDayOff(db: Db, barberId: string, dateObj: Date): Promise<boolean> {
  const dayOff = await db.barberDayOff.findFirst({ where: { barberId, date: dateObj } });
  return dayOff !== null;
}

/**
 * Busy intervals for a barber on a date: PENDING/CONFIRMED appointments plus
 * BlockedSlots. DECLINED appointments are intentionally excluded — they must
 * NOT block their former slot.
 */
export async function getBusyIntervals(
  db: Db,
  barberId: string,
  dateObj: Date,
): Promise<BusyInterval[]> {
  const [appointments, blockedSlots] = await Promise.all([
    db.appointment.findMany({
      where: { barberId, date: dateObj, status: { in: ["PENDING", "CONFIRMED"] } },
      select: { startMinutes: true, endMinutes: true },
    }),
    db.blockedSlot.findMany({
      where: { barberId, date: dateObj },
      select: { startMinutes: true, endMinutes: true },
    }),
  ]);
  return [...appointments, ...blockedSlots];
}

export async function countAppointmentsOnDate(
  db: Db,
  barberId: string,
  dateObj: Date,
): Promise<number> {
  return db.appointment.count({
    where: { barberId, date: dateObj, status: { in: ["PENDING", "CONFIRMED"] } },
  });
}

export interface ComputeFreeSlotsForBarberParams {
  barberId: string;
  dateObj: Date;
  openMinutes: number;
  closeMinutes: number;
  serviceDurationMinutes: number;
}

/** Day-off + busy-interval lookup, then `computeAvailableSlots`, for one barber. */
export async function computeFreeSlotsForBarber(
  db: Db,
  params: ComputeFreeSlotsForBarberParams,
): Promise<number[]> {
  const [isDayOff, busyIntervals] = await Promise.all([
    isBarberDayOff(db, params.barberId, params.dateObj),
    getBusyIntervals(db, params.barberId, params.dateObj),
  ]);

  return computeAvailableSlots({
    openMinutes: params.openMinutes,
    closeMinutes: params.closeMinutes,
    serviceDurationMinutes: params.serviceDurationMinutes,
    busyIntervals,
    isDayOff,
  });
}
