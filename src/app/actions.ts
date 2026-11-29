"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { ingest } from "@/lib/ingest";
import { SESSION_COOKIE, isValidAccessKey, sessionCookie, sessionToken } from "@/lib/auth";
import { requireSession } from "@/lib/session";
import { EXPENSE_CATEGORIES, normalizeCategory, type TxType } from "@/lib/categories";
import { sendToAll } from "@/lib/push";
import { checkBudgetAlerts } from "@/lib/reminders";
import { getBudgetStatus } from "@/lib/budgets";
import { getAccountBalances, getAccounts, resolveAccount } from "@/lib/accounts";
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
    const touched = new Set(r.created.map((t) => t.category));
    const warn = (await getBudgetStatus())
      .filter((b) => touched.has(b.category) && b.ratio >= 0.8)
      .map((b) => `. ${b.category} sudah ${Math.round(b.ratio * 100)}% dari batas`)
      .join("");
    // Entries dated before an account's entered balance are already part of that balance, so they do not move it.
    const snapshots = new Map((await getAccountBalances()).filter((a) => a.balance_at).map((a) => [a.name, a.balance_at!]));
    const before = r.created.filter((t) => t.account && snapshots.has(t.account) && t.occurred_at <= snapshots.get(t.account)!);
    const past = before.length
      ? `. Tidak memotong saldo ${[...new Set(before.map((t) => t.account))].join(", ")} karena terjadi sebelum saldo diisi`
      : "";
    after(() => checkBudgetAlerts().catch((err) => console.error("budget alert failed", err)));
    return { ok: true, message: `Tercatat: ${list}${review}${warn}${past}` };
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
  after(() => checkBudgetAlerts().catch((err) => console.error("budget alert failed", err)));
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

const PUSH_HOSTS = [".push.apple.com", "fcm.googleapis.com", "updates.push.services.mozilla.com", ".notify.windows.com"];

export async function savePushSubscription(sub: { endpoint: string; keys: { p256dh: string; auth: string } }) {
  await requireSession();
  // The server later POSTs to this URL, so accept only real push services (no arbitrary or internal hosts).
  let host = "";
  try {
    const url = new URL(sub.endpoint);
    if (url.protocol === "https:" && !url.port) host = url.hostname;
  } catch {}
  const allowed = PUSH_HOSTS.some((h) => (h.startsWith(".") ? host.endsWith(h) : host === h));
  if (!allowed || !sub.keys?.p256dh || !sub.keys?.auth) throw new Error("Invalid subscription");
  await sql`
    insert into push_subscriptions (endpoint, p256dh, auth) values (${sub.endpoint}, ${sub.keys.p256dh}, ${sub.keys.auth})
    on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth`;
}

export async function removePushSubscription(endpoint: string) {
  await requireSession();
  await sql`delete from push_subscriptions where endpoint = ${endpoint}`;
}

export async function sendTestPush() {
  await requireSession();
  return sendToAll({ title: "Notifikasi aktif", body: "Pengingat tagihan dan batas pengeluaran akan muncul di sini", url: "/" });
}

export async function saveBudgets(_: FormState, form: FormData): Promise<FormState> {
  await requireSession();
  const rows: { category: string; amount: number }[] = [];
  for (const category of EXPENSE_CATEGORIES) {
    const amount = rupiah(str(form, `b:${category}`));
    if (amount > 0) rows.push({ category, amount });
  }
  await sql.begin(async (t) => {
    await t`delete from category_budgets`;
    if (rows.length) await t`insert into category_budgets ${t(rows, "category", "amount")}`;
  });
  revalidatePath("/", "layout");
  return { ok: true, message: "Tersimpan" };
}

const MAX_RECEIPT_CHARS = 1_800_000;

/** Reads a receipt photo (resized JPEG data URL from the client) with AI and records it like a quick note. */
export async function scanReceipt(image: string, note: string): Promise<FormState> {
  await requireSession();
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image) || image.length > MAX_RECEIPT_CHARS) {
    return { message: "Foto tidak bisa dibaca, coba ambil ulang" };
  }
  try {
    const r = await ingest(note.trim().slice(0, 200), "ai", new Date(), image);
    revalidatePath("/", "layout");
    if (r.duplicate) return { message: "Struk ini sudah pernah dicatat" };
    const t = r.created[0];
    if (!t) return { message: "Total belanja tidak terbaca. Coba foto lebih dekat dan terang" };
    after(() => checkBudgetAlerts().catch((err) => console.error("budget alert failed", err)));
    const review = t.needs_review ? ". Lengkapi detailnya di bagian Perlu dilengkapi" : "";
    return { ok: true, message: `Tercatat dari struk: ${t.note ?? t.category} Rp${t.amount.toLocaleString("id-ID")}${review}` };
  } catch (err) {
    console.error("scanReceipt failed", err);
    return { message: "AI sedang tidak bisa dihubungi. Coba lagi" };
  }
}
