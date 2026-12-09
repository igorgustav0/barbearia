export interface BusyInterval {
  startMinutes: number;
  endMinutes: number;
}

export interface ComputeAvailableSlotsParams {
  openMinutes: number;
  closeMinutes: number;
  serviceDurationMinutes: number;
  busyIntervals: BusyInterval[];
  isDayOff: boolean;
  stepMinutes?: number;
}

/**
 * Returns sorted candidate start times (minutes since midnight) at which a
 * service of `serviceDurationMinutes` can be booked without overlapping any
 * `busyIntervals`.
 *
 * Intervals are treated as half-open [start, end): a candidate slot that
 * ends exactly when a busy interval starts (or starts exactly when one
 * ends) does NOT overlap and IS available.
 *
 * Callers are responsible for passing in only PENDING/CONFIRMED
 * appointments and BlockedSlots as `busyIntervals`; DECLINED appointments
 * must not be included.
 */
export function computeAvailableSlots(params: ComputeAvailableSlotsParams): number[] {
  const {
    openMinutes,
    closeMinutes,
    serviceDurationMinutes,
    busyIntervals,
    isDayOff,
    stepMinutes = 15,
  } = params;

  if (isDayOff) {
    return [];
  }

  const slots: number[] = [];

  for (let start = openMinutes; start + serviceDurationMinutes <= closeMinutes; start += stepMinutes) {
    const end = start + serviceDurationMinutes;
    const overlapsBusy = busyIntervals.some(
      (busy) => start < busy.endMinutes && end > busy.startMinutes,
    );
    if (!overlapsBusy) {
      slots.push(start);
    }
  }

  return slots;
}
