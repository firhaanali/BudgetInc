import { connection } from "next/server";
import { cookies } from "next/headers";
import { sql } from "@/lib/db";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";
import { periodOf, shiftPeriod } from "@/lib/time";
import { formatPeriod } from "@/lib/format";

type Row = {
  occurred_at: Date;
  type: string;
  category: string;
  amount: number;
  note: string | null;
  merchant: string | null;
  account: string | null;
  to_account: string | null;
  source: string;
  needs_review: boolean;
};

const TYPES: Record<string, string> = { expense: "Keluar", income: "Masuk", transfer: "Pindah" };
const SOURCES: Record<string, string> = { manual: "Manual", ai: "AI", email: "Email bank", recurring: "Rutin", salary: "Gaji" };

// Quote every cell; text starting with = + - @ gets a leading apostrophe so spreadsheets never run it as a formula.
const cell = (v: string | number) => {
  let s = String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
};

const wib = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 16).replace("T", " ");

/** CSV export. `?p=<offset>` exports one pay period (0 = current); without it, everything. */
export async function GET(request: Request) {
  await connection();
  if (!isValidSession((await cookies()).get(SESSION_COOKIE)?.value)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const p = new URL(request.url).searchParams.get("p");
  const offset = p !== null && /^-?\d{1,3}$/.test(p) ? Math.max(-120, Math.min(0, Number(p))) : null;
  const period = offset === null ? null : shiftPeriod(periodOf(new Date()), offset);

  const rows = await sql<Row[]>`
    select occurred_at, type, category, amount, note, merchant, account, to_account, source, needs_review
    from transactions
    ${period ? sql`where occurred_at >= ${period.start} and occurred_at < ${period.end}` : sql``}
    order by occurred_at, id`;

  const header = ["Tanggal", "Jenis", "Kategori", "Nominal", "Untuk apa", "Tempat", "Rekening", "Ke rekening", "Sumber", "Perlu dilengkapi"];
  const lines = rows.map((r) =>
    [
      wib(r.occurred_at),
      TYPES[r.type] ?? r.type,
      r.category,
      r.amount,
      r.note ?? "",
      r.merchant ?? "",
      r.account ?? "",
      r.to_account ?? "",
      SOURCES[r.source] ?? r.source,
      r.needs_review ? "Ya" : "",
    ]
      .map(cell)
      .join(","),
  );
  // BOM so Excel opens the file as UTF-8.
  const csv = "﻿" + [header.map(cell).join(","), ...lines].join("\r\n") + "\r\n";
  const name = period ? `budgetinc-${formatPeriod(period).replace(/\s+/g, "")}.csv` : "budgetinc-semua.csv";

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name.replace(/[^\w.-]/g, "")}"`,
      "Cache-Control": "no-store",
    },
  });
}
