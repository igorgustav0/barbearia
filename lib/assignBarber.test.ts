import { describe, it, expect } from "vitest";
import { pickBarberForTantoFaz } from "./assignBarber";

describe("pickBarberForTantoFaz", () => {
  it("picks the barber with fewer appointments", () => {
    const result = pickBarberForTantoFaz([
      { barberId: "a", appointmentCountOnDate: 3 },
      { barberId: "b", appointmentCountOnDate: 1 },
    ]);
    expect(result).toBe("b");
  });

  it("breaks ties by first occurrence", () => {
    const result = pickBarberForTantoFaz([
      { barberId: "a", appointmentCountOnDate: 2 },
      { barberId: "b", appointmentCountOnDate: 2 },
    ]);
    expect(result).toBe("a");
  });

  it("returns null for an empty list", () => {
    expect(pickBarberForTantoFaz([])).toBeNull();
  });
});
