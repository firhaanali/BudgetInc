import { describe, expect, it } from "vitest";
import { allocate } from "./wishlist";
import { periodOf, wibDate } from "./time";

const period = periodOf(wibDate(2026, 10, 29, 12));

describe("allocate", () => {
  it("funds items in order so two items are not both called affordable", () => {
    const v = allocate([{ price: 300_000 }, { price: 300_000 }, { price: 1_000_000 }], 500_000, 400_000, period);
    expect(v[0]).toEqual({ kind: "now" });
    expect(v[1]).toMatchObject({ kind: "wait", periods: 1 });
    expect(v[2]).toMatchObject({ kind: "wait", periods: 3 });
  });

  it("covers a negative spendable amount before anything else", () => {
    expect(allocate([{ price: 100_000 }], -300_000, 200_000, period)[0]).toMatchObject({ kind: "wait", periods: 2 });
  });

  it("says out of reach when there is no surplus", () => {
    expect(allocate([{ price: 100_000 }], 0, 0, period)[0]).toEqual({ kind: "no" });
  });
});
