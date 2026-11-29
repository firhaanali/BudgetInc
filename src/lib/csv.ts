// Quote every cell; text starting with = + - @ gets a leading apostrophe so spreadsheets never run it as a formula.
export function csvCell(v: string | number) {
  let s = String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}
