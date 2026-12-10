import { describe, it, expect } from "vitest";
import { hashPassword, verifyPassword, signSessionToken, verifySessionToken } from "./auth";

describe("password hashing", () => {
  it("verifies a correct password against its hash", async () => {
    const hash = await hashPassword("senha-teste");
    expect(await verifyPassword("senha-teste", hash)).toBe(true);
  });
  it("rejects a wrong password", async () => {
    const hash = await hashPassword("senha-teste");
    expect(await verifyPassword("errada", hash)).toBe(false);
  });
});

describe("session tokens", () => {
  it("verifies a token signed with the same secret", () => {
    const token = signSessionToken("secret-1", 60);
    expect(verifySessionToken(token, "secret-1")).toBe(true);
  });
  it("rejects a token signed with a different secret", () => {
    const token = signSessionToken("secret-1", 60);
    expect(verifySessionToken(token, "secret-2")).toBe(false);
  });
  it("rejects an expired token", () => {
    const token = signSessionToken("secret-1", -1);
    expect(verifySessionToken(token, "secret-1")).toBe(false);
  });
});
