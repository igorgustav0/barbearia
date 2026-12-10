import { describe, it, expect } from "vitest";
import { computeAvailableSlots } from "./availability";

const base = { openMinutes: 540, closeMinutes: 1140, serviceDurationMinutes: 30, isDayOff: false };

describe("computeAvailableSlots", () => {
  it("returns the full day in 15-min steps when nothing is busy", () => {
    const slots = computeAvailableSlots({ ...base, busyIntervals: [] });
    expect(slots[0]).toBe(540);
    expect(slots[slots.length - 1]).toBe(1140 - 30); // last slot still fits before close
  });

  it("excludes a slot that overlaps an existing appointment", () => {
    const slots = computeAvailableSlots({ ...base, busyIntervals: [{ startMinutes: 600, endMinutes: 630 }] });
    expect(slots).not.toContain(600);
    expect(slots).not.toContain(615); // would overlap 600-630
    expect(slots).toContain(630);
  });

  it("returns no slots when isDayOff is true", () => {
    const slots = computeAvailableSlots({ ...base, busyIntervals: [], isDayOff: true });
    expect(slots).toEqual([]);
  });

  it("never returns a slot that would run past closing time", () => {
    const slots = computeAvailableSlots({ ...base, busyIntervals: [] });
    expect(slots.every(s => s + base.serviceDurationMinutes <= base.closeMinutes)).toBe(true);
  });
});
