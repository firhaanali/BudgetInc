"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { ingest } from "@/lib/ingest";
import { SESSION_COOKIE, isValidAccessKey, sessionCookie, sessionToken } from "@/lib/auth";
import { requireSession } from "@/lib/session";
import { normalizeCategory, type TxType } from "@/lib/categories";
import { getAccounts, resolveAccount } from "@/lib/accounts";
import { fromWibInput } from "@/lib/format";
import { periodOf } from "@/lib/time";
import { loadHolidays } from "@/lib/holidays";

export type FormState = { ok?: boolean; message?: string } | undefined;

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const rupiah = (v: string) => Number(v.replace(/\D/g, ""));

export async function unlock(_: FormState, form: FormData): Promise<FormState> {
  // Accept either the bare key or the whole access link.
  const raw = str(form, "key");
  const key = raw.match(/[?&#]k=([^&\s]+)/)?.[1] ?? raw;
  if (!isValidAccessKey(decodeURIComponent(key))) return { message: "Kunci tidak cocok" };
  (await cookies()).set(SESSION_COOKIE, sessionToken(), sessionCookie);
  redirect("/");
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
    const review = r.created.some((t) => t.needs_review) ? ". Lengkapi detailnya di bagian Perlu dilengkapi" : "";
    return { ok: true, message: `Tercatat: ${list}${review}` };
  } catch (err) {
    console.error("quickAdd failed", err);
    return { message: "AI sedang tidak bisa dihubungi. Coba lagi atau tambah manual." };
  }
}

export async function saveTransaction(_: FormState, form: FormData): Promise<FormState> {
  await requireSession();
  const id = Number(str(form, "id")) || null;
  const rawType = str(form, "type");
  const type: TxType = rawType === "income" || rawType === "transfer" ? rawType : "expense";
  const amount = rupiah(str(form, "amount"));
  const occurred = str(form, "occurred_at");
  if (!amount) return { message: "Nominal wajib diisi" };
  if (!occurred) return { message: "Tanggal wajib diisi" };
  const accounts = await getAccounts();
  const account = await resolveAccount(str(form, "account"), accounts);
  const toAccount = type === "transfer" ? await resolveAccount(str(form, "to_account"), accounts) : null;
  if (type === "transfer" && (!account || !toAccount)) return { message: "Pilih rekening asal dan tujuan" };
  if (type === "transfer" && account === toAccount) return { message: "Rekening asal dan tujuan harus berbeda" };

  const values = {
    type,
    amount,
    category: normalizeCategory(type, str(form, "category")),
    note: str(form, "note") || null,
    merchant: type === "transfer" ? null : str(form, "merchant") || null,
    account,
    to_account: toAccount,
    needs_review: false,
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

  await loadHolidays();
  const now = new Date();
  // Optionally count a debit that already happened this period so the current budget is accurate.
  const trackFrom = form.get("include_current") === "on" ? periodOf(now).start : now;
  const account = (await resolveAccount(str(form, "account"), await getAccounts())) ?? "Payroll";
  await sql`
    insert into recurring (name, kind, amount, category, day_of_month, start_month, end_month, account, track_from)
    values (${name}, ${kind}, ${amount}, ${normalizeCategory("expense", str(form, "category"))}, ${day},
            ${start + "-01"}, ${end ? end + "-01" : null}, ${account}, ${trackFrom})`;
  revalidatePath("/", "layout");
  return { ok: true, message: `${name} ditambahkan` };
}

export async function deleteRecurring(form: FormData) {
  await requireSession();
  await sql`delete from recurring where id = ${Number(form.get("id"))}`;
  revalidatePath("/", "layout");
}

export async function saveSettings(_: FormState, form: FormData): Promise<FormState> {
  await requireSession();
  const salary = rupiah(str(form, "salary_amount"));
  await loadHolidays();
  // Start counting salary from the current period so this month's payday is included.
  await sql`
    update settings
    set salary_amount = ${salary},
        salary_since = coalesce(salary_since, ${periodOf(new Date()).start})
    where id = 1`;
  revalidatePath("/", "layout");
  return { ok: true, message: "Tersimpan" };
}

export async function addAccount(_: FormState, form: FormData): Promise<FormState> {
  await requireSession();
  const name = await resolveAccount(str(form, "name"), await getAccounts());
  if (!name) return { message: "Nama kosong atau rekening sudah 20" };
  revalidatePath("/", "layout");
  return { ok: true, message: `${name} ditambahkan` };
}

export async function deleteAccount(form: FormData) {
  await requireSession();
  // Past transactions keep the name as text, so history stays readable.
  await sql`delete from accounts where name = ${str(form, "name")}`;
  revalidatePath("/", "layout");
}

export async function setAccountBalance(_: FormState, form: FormData): Promise<FormState> {
  await requireSession();
  const raw = str(form, "balance");
  if (!/\d/.test(raw)) return { message: "Isi saldo sekarang" };
  const credit = str(form, "kind") === "credit";
  const dueDay = Number(str(form, "due_day"));
  if (credit && !(dueDay >= 1 && dueDay <= 31)) return { message: "Isi tanggal jatuh tempo 1–31" };
  // A credit account stores what is owed as a negative balance.
  const balance = credit ? -rupiah(raw) : rupiah(raw) * (raw.trim().startsWith("-") ? -1 : 1);
  await sql`
    update accounts
    set opening_balance = ${balance}, balance_at = now(), kind = ${credit ? "credit" : "cash"}, due_day = ${credit ? dueDay : null}
    where name = ${str(form, "name")}`;
  revalidatePath("/", "layout");
  return { ok: true, message: "Tersimpan" };
}

export async function addWish(_: FormState, form: FormData): Promise<FormState> {
  await requireSession();
  const name = str(form, "name").slice(0, 80);
  const price = rupiah(str(form, "price"));
  if (!name || !price) return { message: "Nama dan harga wajib diisi" };
  await sql`insert into wishlist (name, price, need) values (${name}, ${price}, ${form.get("need") === "on"})`;
  revalidatePath("/rencana");
  return { ok: true, message: `${name} ditambahkan` };
}

export async function markWishBought(form: FormData) {
  await requireSession();
  await sql`update wishlist set bought_at = now() where id = ${Number(form.get("id"))}`;
  revalidatePath("/rencana");
}

export async function deleteWish(form: FormData) {
  await requireSession();
  await sql`delete from wishlist where id = ${Number(form.get("id"))}`;
  revalidatePath("/rencana");
}

export async function updateRecurring(_: FormState, form: FormData): Promise<FormState> {
  await requireSession();
  const id = Number(str(form, "id"));
  const name = str(form, "name");
  const amount = rupiah(str(form, "amount"));
  const day = Number(str(form, "day_of_month"));
  const end = str(form, "end_month");
  if (!name || !amount) return { message: "Nama dan nominal wajib diisi" };
  if (!(day >= 1 && day <= 31)) return { message: "Tanggal potong harus 1–31" };
  if (end && !/^\d{4}-\d{2}$/.test(end)) return { message: "Bulan terakhir tidak valid" };
  const account = (await resolveAccount(str(form, "account"), await getAccounts())) ?? "Payroll";
  // Only future debits change; ones already recorded keep their amount and account.
  const [row] = await sql`
    update recurring
    set name = ${name}, amount = ${amount}, day_of_month = ${day}, account = ${account},
        category = ${normalizeCategory("expense", str(form, "category"))},
        end_month = ${end ? end + "-01" : null}
    where id = ${id} and (${end ? end + "-01" : null}::date is null or ${end ? end + "-01" : null}::date >= start_month)
    returning id`;
  if (!row) return { message: "Bulan terakhir tidak boleh sebelum bulan mulai" };
  revalidatePath("/", "layout");
  return { ok: true, message: "Tersimpan" };
}
