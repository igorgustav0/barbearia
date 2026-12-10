import { describe, it, expect } from "vitest";
import { formatPriceCents } from "./money";

describe("formatPriceCents", () => {
  it("formats 3500 as R$ 35,00", () => {
    expect(formatPriceCents(3500)).toBe("R$ 35,00");
  });
  it("formats null as A combinar", () => {
    expect(formatPriceCents(null)).toBe("A combinar");
  });
});
