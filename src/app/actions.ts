"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { ingest } from "@/lib/ingest";
import { SESSION_COOKIE, safeEqual, sessionToken } from "@/lib/auth";
import { requireSession } from "@/lib/session";
import { normalizeCategory, type TxType } from "@/lib/categories";
import { fromWibInput } from "@/lib/format";
import { periodOf } from "@/lib/time";

export type FormState = { ok?: boolean; message?: string } | undefined;

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const rupiah = (v: string) => Number(v.replace(/\D/g, ""));

export async function login(_: FormState, form: FormData): Promise<FormState> {
  if (!process.env.APP_PASSCODE || !process.env.SESSION_SECRET) {
    return { message: "APP_PASSCODE dan SESSION_SECRET belum diatur di environment" };
  }
  // Reserve the attempt atomically before checking the passcode, so parallel requests cannot bypass the lock.
  // From the 5th attempt on, lock for 1, 2, 4… minutes (max 24 hours).
  const [attempt] = await sql`
    update settings
    set failed_logins = failed_logins + 1,
        locked_until = case when failed_logins + 1 >= 5
          then now() + least(power(2, least(failed_logins + 1 - 5, 11)), 1440) * interval '1 minute'
          else null end
    where id = 1 and (locked_until is null or locked_until <= now())
    returning id`;
  if (!attempt) {
    const [lock] = await sql<{ locked_until: Date }[]>`select locked_until from settings where id = 1`;
    return { message: `Terlalu banyak percobaan. Coba lagi setelah ${lock.locked_until.toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta" })}` };
  }
  if (!safeEqual(str(form, "passcode"), process.env.APP_PASSCODE)) {
    return { message: "Passcode salah" };
  }
  await sql`update settings set failed_logins = 0, locked_until = null where id = 1`;
  (await cookies()).set(SESSION_COOKIE, sessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

export async function quickAdd(_: FormState, form: FormData): Promise<FormState> {
  await requireSession();
  const text = str(form, "text");
  if (!text) return { message: "Tulis dulu, misal: makan 25rb" };
  try {
    const r = await ingest(text, "ai");
    revalidatePath("/", "layout");
    if (r.created.length === 0) return { message: "AI tidak menemukan nominal. Coba tulis seperti: bensin 30rb" };
    const list = r.created.map((t) => `${t.note ?? t.category} Rp${t.amount.toLocaleString("id-ID")}`).join(", ");
    return { ok: true, message: `Tercatat: ${list}` };
  } catch (err) {
    console.error("quickAdd failed", err);
    return { message: "AI sedang tidak bisa dihubungi. Coba lagi atau tambah manual." };
  }
}

export async function saveTransaction(_: FormState, form: FormData): Promise<FormState> {
  await requireSession();
  const id = Number(str(form, "id")) || null;
  const type: TxType = str(form, "type") === "income" ? "income" : "expense";
  const amount = rupiah(str(form, "amount"));
  const occurred = str(form, "occurred_at");
  if (!amount) return { message: "Nominal wajib diisi" };
  if (!occurred) return { message: "Tanggal wajib diisi" };

  const values = {
    type,
    amount,
    category: normalizeCategory(type, str(form, "category")),
    merchant: str(form, "merchant") || null,
    note: str(form, "note") || null,
    occurred_at: fromWibInput(occurred),
  };
  if (id) {
    await sql`update transactions set ${sql(values)} where id = ${id}`;
  } else {
    await sql`insert into transactions ${sql({ ...values, source: "manual" })}`;
  }
  revalidatePath("/", "layout");
  redirect("/transactions");
}

export async function deleteTransaction(form: FormData) {
  await requireSession();
  await sql`delete from transactions where id = ${Number(form.get("id"))}`;
  revalidatePath("/", "layout");
  redirect("/transactions");
}

export async function saveRecurring(_: FormState, form: FormData): Promise<FormState> {
  await requireSession();
  const kind = str(form, "kind");
  const name = str(form, "name");
  const amount = rupiah(str(form, "amount"));
  const day = Number(str(form, "day_of_month"));
  const start = str(form, "start_month");
  const end = str(form, "end_month");
  if (!["installment", "subscription", "bill"].includes(kind)) return { message: "Jenis tidak valid" };
  if (!name || !amount) return { message: "Nama dan nominal wajib diisi" };
  if (!(day >= 1 && day <= 31)) return { message: "Tanggal potong harus 1–31" };
  if (!/^\d{4}-\d{2}$/.test(start)) return { message: "Bulan mulai wajib diisi" };
  if (kind === "installment" && !/^\d{4}-\d{2}$/.test(end)) return { message: "Cicilan wajib punya bulan terakhir" };
  if (end && end < start) return { message: "Bulan terakhir tidak boleh sebelum bulan mulai" };

  const now = new Date();
  // Optionally count a debit that already happened this period so the current budget is accurate.
  const trackFrom = form.get("include_current") === "on" ? periodOf(now).start : now;
  await sql`
    insert into recurring (name, kind, amount, category, day_of_month, start_month, end_month, track_from)
    values (${name}, ${kind}, ${amount}, ${normalizeCategory("expense", str(form, "category"))}, ${day},
            ${start + "-01"}, ${end ? end + "-01" : null}, ${trackFrom})`;
  revalidatePath("/", "layout");
  return { ok: true, message: `${name} ditambahkan` };
}

export async function toggleRecurring(form: FormData) {
  await requireSession();
  await sql`update recurring set active = not active, track_from = now() where id = ${Number(form.get("id"))}`;
  revalidatePath("/", "layout");
}

export async function deleteRecurring(form: FormData) {
  await requireSession();
  await sql`delete from recurring where id = ${Number(form.get("id"))}`;
  revalidatePath("/", "layout");
}

export async function saveSettings(_: FormState, form: FormData): Promise<FormState> {
  await requireSession();
  const salary = rupiah(str(form, "salary_amount"));
  // Start counting salary from the current period so this month's payday is included.
  await sql`
    update settings
    set salary_amount = ${salary},
        salary_since = coalesce(salary_since, ${periodOf(new Date()).start})
    where id = 1`;
  revalidatePath("/", "layout");
  return { ok: true, message: "Tersimpan" };
}
