import { describe, it, expect } from "vitest";
import { minutesToHHMM, hhmmToMinutes, weekdayNamePt } from "./time";

describe("minutesToHHMM", () => {
  it("formats 540 as 09:00", () => {
    expect(minutesToHHMM(540)).toBe("09:00");
  });
  it("formats 1140 as 19:00", () => {
    expect(minutesToHHMM(1140)).toBe("19:00");
  });
});

describe("hhmmToMinutes", () => {
  it("parses 09:00 as 540", () => {
    expect(hhmmToMinutes("09:00")).toBe(540);
  });
});

describe("weekdayNamePt", () => {
  it("names 0 as domingo and 6 as sábado", () => {
    expect(weekdayNamePt(0)).toBe("domingo");
    expect(weekdayNamePt(6)).toBe("sábado");
  });
});
