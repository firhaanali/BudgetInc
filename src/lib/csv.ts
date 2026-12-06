// Every cell is quoted, and text starting with = + - @ gets an apostrophe so spreadsheets never run it
export function csvCell(v: string | number) {
  let s = String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}
