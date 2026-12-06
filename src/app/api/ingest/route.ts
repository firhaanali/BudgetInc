import { after } from "next/server";
import { ingest } from "@/lib/ingest";
import { checkBudgetAlerts } from "@/lib/reminders";
import { safeEqual } from "@/lib/auth";
import { creditNotice } from "@/lib/credit";
import { loadCalendar } from "@/lib/calendar";

/**
 * Called by iOS Shortcuts.
 * POST { "text": "makan 25rb" }        -> parse a quick note
 * POST { "email": "<email body>" }     -> parse a bank notification email
 * Header: Authorization: Bearer <INGEST_TOKEN>
 */
export async function POST(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!safeEqual(token, process.env.INGEST_TOKEN)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  await loadCalendar();

  let body: { text?: unknown; email?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Body harus JSON" }, { status: 400 });
  }

  const isEmail = typeof body.email === "string";
  const input = isEmail ? body.email : body.text;
  if (typeof input !== "string" || !input.trim()) {
    return Response.json({ error: "Isi 'text' atau 'email' wajib diisi" }, { status: 400 });
  }

  try {
    const result = await ingest(input, isEmail ? "email" : "ai");
    after(() => checkBudgetAlerts().catch((err) => console.error("budget alert failed", err)));
    const message = summarize(result) + (result.created.length ? await creditNotice(result.created) : "");
    return Response.json({ ...result, message });
  } catch (err) {
    console.error("ingest failed", err);
    return Response.json({ error: "Gagal memproses, coba lagi" }, { status: 502 });
  }
}

function summarize(r: Awaited<ReturnType<typeof ingest>>) {
  if (r.duplicate) return "Email ini sudah pernah dicatat";
  if (r.created.length === 0 && r.skipped.length === 0) return "Tidak ada transaksi yang terbaca";
  if (r.created.length === 0) return "Dilewati: sudah tercatat otomatis";
  const rp = (n: number) => "Rp" + n.toLocaleString("id-ID");
  const parts = r.created.map((t) => `${t.type === "income" ? "+" : t.type === "expense" ? "-" : ""}${rp(t.amount)} ${t.note ?? t.category}`);
  if (r.skipped.length) parts.push(`${r.skipped.length} dilewati (sudah tercatat)`);
  const review = r.created.some((t) => t.needs_review) ? ". Lengkapi detailnya di app" : "";
  return "Tercatat: " + parts.join(", ") + review;
}
