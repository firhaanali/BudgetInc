import { describe, expect, it } from "vitest";
import { csvCell } from "./csv";

describe("csvCell", () => {
  it("quotes values and doubles inner quotes", () => {
    expect(csvCell('Warteg "Bahari", Tebet')).toBe('"Warteg ""Bahari"", Tebet"');
  });

  it("neutralises spreadsheet formulas from untrusted text", () => {
    for (const s of ["=HYPERLINK(\"x\")", "+1", "-1", "@SUM(A1)"]) expect(csvCell(s).startsWith(`"'`)).toBe(true);
  });

  it("leaves numbers as numbers", () => {
    expect(csvCell(-25000)).toBe('"-25000"');
  });
});
