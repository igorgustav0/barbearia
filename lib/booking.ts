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

/**
 * The shop (Barbearia Alfa 2, Barra Grande) is in America/Sao_Paulo, a fixed
 * UTC-3 offset — Brazil has not observed DST since 2019, so there is no
 * seasonal adjustment to worry about here.
 *
 * "Today"/"now" for past-date/past-time rejection must be computed in this
 * shop-local time, not raw UTC: at local 10:00 (UTC 13:00), a request for
 * local 11:00 is still in the future, but comparing UTC-labelled minutes
 * directly would wrongly reject it as "past" for roughly the next 3 hours
 * of every day.
 */
const SHOP_UTC_OFFSET_MINUTES = -180;

/**
 * The current instant, shifted so that reading its UTC fields (hours,
 * minutes, date) yields shop-local wall-clock values. This is only valid
 * because the offset is fixed (no DST) — do not reuse this trick for a
 * timezone that observes DST.
 */
function shopLocalNow(): Date {
  return new Date(Date.now() + SHOP_UTC_OFFSET_MINUTES * 60 * 1000);
}

/** Today's date in shop-local time, as "YYYY-MM-DD". */
export function todayDateStr(): string {
  return shopLocalNow().toISOString().slice(0, 10);
}

/** Whether `dateStr` ("YYYY-MM-DD") is strictly before today (shop-local). */
export function isPastDateStr(dateStr: string): boolean {
  return dateStr < todayDateStr();
}

/** Minutes since local midnight right now, in shop-local time. */
export function nowMinutesShopLocal(): number {
  const now = shopLocalNow();
  return now.getUTCHours() * 60 + now.getUTCMinutes();
}

/**
 * Drops any slot on today's date (shop-local) that starts before shop-local
 * "now", so the grid never offers a time that would then be rejected as
 * past when the client tries to submit it. Slots on a future date are
 * returned unchanged.
 */
export function filterOutPastSlots(dateStr: string, slots: number[]): number[] {
  if (dateStr !== todayDateStr()) return slots;
  const nowMinutes = nowMinutesShopLocal();
  return slots.filter((startMinutes) => startMinutes >= nowMinutes);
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
