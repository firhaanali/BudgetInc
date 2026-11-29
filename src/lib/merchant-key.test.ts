import { describe, expect, it } from "vitest";
import { merchantKey } from "./merchant-key";

describe("merchantKey", () => {
  it("matches the same place written differently", () => {
    expect(merchantKey("BAKMI JAYA, Tebet")).toBe(merchantKey("bakmi  jaya tebet"));
    expect(merchantKey("Solaria - Mall")).toBe("solaria mall");
  });

  it("ignores empty or one-letter names", () => {
    expect(merchantKey(null)).toBeNull();
    expect(merchantKey(" - ")).toBeNull();
    expect(merchantKey("A")).toBeNull();
  });
});
