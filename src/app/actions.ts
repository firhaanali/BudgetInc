"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { ingest, receiptKey } from "@/lib/ingest";
import { readReceiptItems } from "@/lib/ai";
import { getFriendDebts } from "@/lib/debts";
import { normalizePhone } from "@/lib/whatsapp";
import { ME, splitBill, toPortions, type SplitLine } from "@/lib/split";
import { SESSION_COOKIE, isValidAccessKey, sessionCookie, sessionToken } from "@/lib/auth";
import { requireSession } from "@/lib/session";
import { EXPENSE_CATEGORIES, normalizeCategory, type TxType } from "@/lib/categories";
import { sendToAll } from "@/lib/push";
import { checkBudgetAlerts } from "@/lib/reminders";
import { getBudgetStatus } from "@/lib/budgets";
import { learnMerchant } from "@/lib/merchants";
import { backupDatabase } from "@/lib/backup";
import { creditNotice } from "@/lib/credit";
import { getAccountBalances, getAccounts, resolveAccount } from "@/lib/accounts";
import { fromWibInput, toWibInput } from "@/lib/format";
import { periodOf } from "@/lib/time";
import { getSettings } from "@/lib/settings";
import { linkPayment } from "@/lib/schedule";
import { loadCalendar } from "@/lib/calendar";

export type FormState = { ok?: boolean; message?: string } | undefined;

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const rupiah = (v: string) => Number(v.replace(/\D/g, ""));

export async function unlock(_: FormState, form: FormData): Promise<FormState> {
  // Accept either the bare key or the whole access link
  const raw = str(form, "key");
  const key = raw.match(/[?&#]k=([^&\s]+)/)?.[1] ?? raw;
  if (!isValidAccessKey(decodeURIComponent(key))) return { message: "Kunci tidak cocok" };
  (await cookies()).set(SESSION_COOKIE, sessionToken(), sessionCookie);
  redirect("/");
}

const QUEUE_MAX_AGE = 7 * 24 * 3600_000;

// key identifies the note on the phone so a retry is not saved twice
// typedAt keeps the time of a note queued offline, so kemarin still means the right day
export async function quickAdd(text: string, key?: string, typedAt?: number): Promise<FormState & { retry?: boolean }> {
  await requireSession();
  text = String(text ?? "").trim();
  if (!text) return { message: "Tulis dulu, misal: makan 25rb" };
  const nowMs = Date.now();
  const at = typeof typedAt === "number" && typedAt <= nowMs && typedAt > nowMs - QUEUE_MAX_AGE ? new Date(typedAt) : new Date(nowMs);
  const noteKey = typeof key === "string" && /^[\w-]{8,64}$/.test(key) ? key : undefined;
  try {
    const r = await ingest(text, "ai", { now: at, key: noteKey });
    revalidatePath("/", "layout");
    if (r.duplicate) return { ok: true, message: "Catatan ini sudah tercatat" };
    if (r.created.length === 0) return { message: "AI tidak menemukan nominal. Coba tulis seperti: bensin 30rb" };
    const list = r.created.map((t) => `${t.note ?? t.category} Rp${t.amount.toLocaleString("id-ID")}`).join(", ");
    const review = r.created.some((t) => t.needs_review) ? ". Lengkapi detailnya di bagian Perlu dilengkapi" : "";
    const touched = new Set(r.created.map((t) => t.category));
    const warn = (await getBudgetStatus())
      .filter((b) => touched.has(b.category) && b.ratio >= 0.8)
      .map((b) => `. ${b.category} sudah ${Math.round(b.ratio * 100)}% dari batas`)
      .join("");
    // Entries dated before an account's entered balance are already part of that balance, so they do not move it
    const snapshots = new Map((await getAccountBalances()).filter((a) => a.balance_at).map((a) => [a.name, a.balance_at!]));
    const before = r.created.filter((t) => t.account && snapshots.has(t.account) && t.occurred_at <= snapshots.get(t.account)!);
    const past = before.length
      ? `. Tidak memotong saldo ${[...new Set(before.map((t) => t.account))].join(", ")} karena terjadi sebelum saldo diisi`
      : "";
    after(() => checkBudgetAlerts().catch((err) => console.error("budget alert failed", err)));
    const credit = await creditNotice(r.created);
    return { ok: true, message: `Tercatat: ${list}${review}${warn}${past}${credit}` };
  } catch (err) {
    console.error("quickAdd failed", err);
    return { retry: true, message: "AI sedang tidak bisa dihubungi. Coba lagi atau tambah manual." };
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
    if (form.has("recurring") || type !== "expense") await linkPayment(id, Number(str(form, "recurring")) || null);
  } else {
    const [row] = await sql<{ id: number }[]>`insert into transactions ${sql({ ...values, source: "manual" })} returning id`;
    if (type === "expense") await linkPayment(row.id);
  }
  // The choice for a place is reused for later entries and fills in ones still waiting
  if (type === "expense" && values.merchant) await learnMerchant(values.merchant, values.category, account);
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

  const now = new Date();
  const autopay = form.get("autopay") === "on";
  // An automatic debit that already happened this period can be written now so the current budget is accurate
  const trackFrom = autopay && form.get("include_current") === "on" ? periodOf(now).start : now;
  const account = (await resolveAccount(str(form, "account"), await getAccounts())) ?? (await getSettings()).salary_account;
  await sql`
    insert into recurring (name, kind, amount, category, day_of_month, start_month, end_month, account, track_from, autopay)
    values (${name}, ${kind}, ${amount}, ${normalizeCategory("expense", str(form, "category"))}, ${day},
            ${start + "-01"}, ${end ? end + "-01" : null}, ${account}, ${trackFrom}, ${autopay})`;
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
  const day = Number(str(form, "payday_day") || 25);
  const shift = str(form, "payday_shift") || "before";
  if (!Number.isInteger(day) || day < 1 || day > 31) return { message: "Tanggal gajian harus 1–31" };
  if (!["before", "after", "none"].includes(shift)) return { message: "Pilihan hari libur tidak valid" };
  const account = await resolveAccount(str(form, "salary_account"), await getAccounts(), { create: false });
  await sql`update settings set payday_day = ${day}, payday_shift = ${shift}, salary_account = coalesce(${account}, salary_account) where id = 1`;
  // Periods depend on the payday just saved
  await loadCalendar();
  // Start counting salary from the current period so this month's payday is included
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
  // Past transactions keep the name as text, so history stays readable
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
  const closeRaw = str(form, "close_day");
  const closeDay = closeRaw ? Number(closeRaw) : null;
  if (credit && closeDay !== null && !(Number.isInteger(closeDay) && closeDay >= 1 && closeDay <= 31)) {
    return { message: "Tanggal tutup tagihan 1–31, atau kosongkan" };
  }
  // A credit account stores what is owed as a negative balance
  const balance = credit ? -rupiah(raw) : rupiah(raw) * (raw.trim().startsWith("-") ? -1 : 1);
  await sql`
    update accounts
    set opening_balance = ${balance}, balance_at = now(), kind = ${credit ? "credit" : "cash"}, due_day = ${credit ? dueDay : null},
        close_day = ${credit ? closeDay : null}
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

export async function saveInvestment(_: FormState, form: FormData): Promise<FormState> {
  await requireSession();
  const value = str(form, "value");
  const target = rupiah(str(form, "target"));
  if (value) await sql`insert into investment_values (value) values (${rupiah(value)})`;
  // An empty target removes it
  await sql`update settings set investment_target = ${target || null} where id = 1`;
  revalidatePath("/rencana");
  return { ok: true, message: "Tersimpan" };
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
  const account = (await resolveAccount(str(form, "account"), await getAccounts())) ?? (await getSettings()).salary_account;
  // Only future debits change. Recorded ones keep their amount and account
  const [row] = await sql`
    update recurring
    set name = ${name}, amount = ${amount}, day_of_month = ${day}, account = ${account},
        category = ${normalizeCategory("expense", str(form, "category"))},
        end_month = ${end ? end + "-01" : null}, autopay = ${form.get("autopay") === "on"}
    where id = ${id} and (${end ? end + "-01" : null}::date is null or ${end ? end + "-01" : null}::date >= start_month)
    returning id`;
  if (!row) return { message: "Bulan terakhir tidak boleh sebelum bulan mulai" };
  revalidatePath("/", "layout");
  return { ok: true, message: "Tersimpan" };
}

const PUSH_HOSTS = [".push.apple.com", "fcm.googleapis.com", "updates.push.services.mozilla.com", ".notify.windows.com"];

export async function savePushSubscription(sub: { endpoint: string; keys: { p256dh: string; auth: string } }) {
  await requireSession();
  // The server later posts to this URL, so only real push services are accepted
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

export async function scanReceipt(image: string, note: string): Promise<FormState> {
  await requireSession();
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image) || image.length > MAX_RECEIPT_CHARS) {
    return { message: "Foto tidak bisa dibaca, coba ambil ulang" };
  }
  try {
    const r = await ingest(note.trim().slice(0, 200), "ai", { image });
    revalidatePath("/", "layout");
    if (r.duplicate) return { message: "Struk ini sudah pernah dicatat" };
    const t = r.created[0];
    if (!t) return { message: "Total belanja tidak terbaca. Coba foto lebih dekat dan terang" };
    after(() => checkBudgetAlerts().catch((err) => console.error("budget alert failed", err)));
    const review = t.needs_review ? ". Lengkapi detailnya di bagian Perlu dilengkapi" : "";
    const credit = await creditNotice(r.created);
    return { ok: true, message: `Tercatat dari struk: ${t.note ?? t.category} Rp${t.amount.toLocaleString("id-ID")}${review}${credit}` };
  } catch (err) {
    console.error("scanReceipt failed", err);
    return { message: "AI sedang tidak bisa dihubungi. Coba lagi" };
  }
}

const personName = (v: string) => v.replace(/[^\p{L}\p{N} .'-]/gu, "").trim().replace(/\s+/g, " ").slice(0, 20);

// A friend paying for the user, or the user paying or lending for a friend
export async function addDebt(_: FormState, form: FormData): Promise<FormState> {
  await requireSession();
  const owe = str(form, "direction") !== "owed";
  const person = personName(str(form, "person"));
  const amount = rupiah(str(form, "amount"));
  if (!person || !amount) return { message: "Nama teman dan nominal wajib diisi" };
  const accounts = await getAccounts();
  const debtAccount = await resolveAccount(`${owe ? "Utang" : "Piutang"} ${person}`, accounts);
  if (!debtAccount) return { message: "Rekening sudah 20, hapus yang tidak terpakai dulu" };
  const note = str(form, "note").slice(0, 80) || null;

  if (owe) {
    // The friend paid, so it is spending now and cash leaves only when the user pays back
    await sql`insert into transactions ${sql({
      type: "expense", amount, category: normalizeCategory("expense", str(form, "category")), note, merchant: null,
      account: debtAccount, to_account: null, needs_review: false, source: "manual", occurred_at: new Date(),
    })}`;
  } else {
    const from = await resolveAccount(str(form, "account"), accounts, { create: false });
    if (!from) return { message: "Pilih rekening yang dipakai" };
    await sql`insert into transactions ${sql({
      type: "transfer", amount, category: "Pindah Dana", note: note ?? `Dipinjam ${person}`, merchant: null,
      account: from, to_account: debtAccount, needs_review: false, source: "manual", occurred_at: new Date(),
    })}`;
  }
  revalidatePath("/", "layout");
  return { ok: true, message: owe ? `Utang ke ${person} dicatat` : `${person} berutang, dicatat` };
}

// Settles everything with one friend. What both owe each other is netted first, then only the difference moves as money
export async function settleDebt(_: FormState, form: FormData): Promise<FormState> {
  await requireSession();
  const person = str(form, "person").toLowerCase();
  const balances = await getAccountBalances();
  const mine = balances.filter((a) => (a.kind === "owe" || a.kind === "owed") && a.name.replace(/^(utang|piutang)\s+/i, "").toLowerCase() === person);
  const owedAcc = mine.find((a) => a.kind === "owed");
  const oweAcc = mine.find((a) => a.kind === "owe");
  if (!owedAcc && !oweAcc) return { message: "Utang tidak ditemukan" };
  const name = (owedAcc ?? oweAcc)!.name.replace(/^(utang|piutang)\s+/i, "");
  const owedAmount = Math.max(0, owedAcc?.balance ?? 0);
  const oweAmount = Math.max(0, -(oweAcc?.balance ?? 0));
  const offset = Math.min(owedAmount, oweAmount);
  const net = owedAmount - oweAmount;
  const remaining = Math.abs(net);
  const owe = net < 0;
  const debt = owe ? oweAcc : owedAcc;
  const cash = balances.find((a) => a.name === str(form, "account") && a.kind === "cash");
  const paid = rupiah(str(form, "amount"));
  if (!offset && !remaining) return { message: "Sudah lunas" };
  if (remaining && !paid) return { message: "Isi nominal yang dibayar" };
  if (remaining && !cash) return { message: "Pilih rekening yang dipakai" };
  const settled = Math.min(paid, remaining);
  const extra = paid - settled;
  const now = new Date();
  const base = { merchant: null, needs_review: false, source: "manual", occurred_at: now };
  await sql.begin(async (t) => {
    if (offset) {
      await t`insert into transactions ${t({
        ...base, type: "transfer", amount: offset, category: "Pindah Dana", note: `Saling potong utang ${name}`,
        account: owedAcc!.name, to_account: oweAcc!.name,
      })}`;
    }
    if (settled && cash && debt) {
      await t`insert into transactions ${t({
        ...base, type: "transfer", amount: settled, category: "Pindah Dana",
        note: `${settled < remaining ? "Cicilan" : owe ? "Bayar" : "Pelunasan"} ${debt.name.toLowerCase()}`,
        account: owe ? cash.name : debt.name, to_account: owe ? debt.name : cash.name,
      })}`;
    }
    // Anything paid beyond the open balance is real spending or income
    if (extra && cash) {
      await t`insert into transactions ${t({
        ...base, type: owe ? "expense" : "income", amount: extra, category: owe ? "Lainnya" : "Pemasukan Lain",
        note: owe ? `Lebih bayar ke ${name}` : `Lebih bayar dari ${name}`, account: cash.name, to_account: null,
      })}`;
    }
  });
  revalidatePath("/", "layout");
  const netted = offset ? `Saling potong Rp${offset.toLocaleString("id-ID")}. ` : "";
  if (!remaining) return { ok: true, message: `${netted}Impas` };
  if (settled < remaining) return { ok: true, message: `${netted}Dicicil, sisa Rp${(remaining - settled).toLocaleString("id-ID")}` };
  return { ok: true, message: `${netted}${extra ? `Lunas, lebih Rp${extra.toLocaleString("id-ID")} dicatat` : "Lunas"}` };
}

// Records the gap between the real and app balance of each account,
// so spending that was never written down shows up in the analysis
export async function reconcileBalances(_: FormState, form: FormData): Promise<FormState> {
  await requireSession();
  const balances = await getAccountBalances();
  const rows: Record<string, unknown>[] = [];
  const changes: string[] = [];
  for (const a of balances) {
    if (a.kind !== "cash" || a.balance === null) continue;
    const raw = str(form, `real:${a.name}`);
    if (!/\d/.test(raw)) continue;
    const real = rupiah(raw);
    const diff = real - a.balance;
    if (diff === 0) continue;
    rows.push({
      type: diff < 0 ? "expense" : "income",
      amount: Math.abs(diff),
      category: diff < 0 ? "Lainnya" : "Pemasukan Lain",
      note: diff < 0 ? "Selisih saldo, tidak tercatat" : "Selisih saldo",
      merchant: null,
      account: a.name,
      to_account: null,
      needs_review: false,
      source: "manual",
      occurred_at: new Date(),
    });
    changes.push(`${a.name} ${diff < 0 ? "−" : "+"}Rp${Math.abs(diff).toLocaleString("id-ID")}`);
  }
  if (rows.length) await sql`insert into transactions ${sql(rows)}`;
  await sql`update settings set reconciled_at = now() where id = 1`;
  revalidatePath("/", "layout");
  return { ok: true, message: changes.length ? `Disesuaikan: ${changes.join(", ")}` : "Semua saldo sudah cocok" };
}

export async function createBackupNow(): Promise<FormState> {
  await requireSession();
  try {
    const name = await backupDatabase();
    revalidatePath("/atur/cadangan");
    return name ? { ok: true, message: "Cadangan dibuat" } : { message: "Penyimpanan cadangan belum diatur" };
  } catch (err) {
    console.error("backup failed", err);
    return { message: "Gagal membuat cadangan, coba lagi" };
  }
}

export type ReceiptDraft = {
  key: string;
  merchant: string | null;
  activity: string | null;
  occurred_at: string;
  lines: SplitLine[];
  free: number;
  service: number;
  tax: number;
  discount: number;
  total: number;
  friends: string[];
  accounts: string[];
};

// Reads every line of a shared bill so the user can say who ordered what. Nothing is saved yet
export async function readReceipt(image: string): Promise<{ draft?: ReceiptDraft; message?: string }> {
  await requireSession();
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image) || image.length > MAX_RECEIPT_CHARS) {
    return { message: "Foto tidak bisa dibaca, coba ambil ulang" };
  }
  const key = receiptKey(image);
  const [seen] = await sql`select 1 from transactions where dedupe_key like ${key + ":%"} limit 1`;
  if (seen) return { message: "Struk ini sudah pernah dicatat" };
  try {
    const now = new Date();
    const [r, balances] = await Promise.all([readReceiptItems(image, now), getAccountBalances()]);
    const lines = toPortions(r.items);
    if (!lines.some((l) => l.price > 0)) return { message: "Item di struk tidak terbaca. Coba foto lebih dekat dan terang" };
    const friends = [...new Set(balances.filter((a) => a.kind === "owe" || a.kind === "owed").map((a) => a.name.replace(/^(utang|piutang)\s+/i, "")))];
    return {
      draft: {
        key,
        merchant: r.merchant,
        activity: r.activity,
        occurred_at: toWibInput(r.occurred_at ?? now),
        lines: lines.filter((l) => l.price > 0),
        free: lines.filter((l) => l.price === 0).length,
        service: r.service,
        tax: r.tax,
        discount: r.discount,
        total: r.total,
        friends,
        accounts: balances.filter((a) => a.kind === "cash" || a.kind === "credit").map((a) => a.name),
      },
    };
  } catch (err) {
    console.error("readReceipt failed", err);
    return { message: "AI sedang tidak bisa dihubungi. Coba lagi" };
  }
}

export type SplitInput = {
  key: string;
  merchant: string;
  note: string;
  category: string;
  occurred_at: string;
  payer: string;
  account: string;
  lines: SplitLine[];
  service: number;
  tax: number;
  discount: number;
};

const MAX_LINES = 200;
const wholeRupiah = (v: unknown, max = 100_000_000) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max ? (v as number) : null);
const rp = (n: number) => `Rp${n.toLocaleString("id-ID")}`;

export type Contact = { person: string; phone: string | null; net: number; open: { note: string; amount: number }[] };
export type SplitResult = FormState & { contacts?: Contact[] };

// Saves a shared bill. The user's share is spending, and what friends owe or what the user owes a friend becomes a debt
export async function saveSplit(input: SplitInput): Promise<SplitResult> {
  await requireSession();
  if (!/^receipt:[0-9a-f]{32}$/.test(input.key)) return { message: "Foto struk tidak dikenali, ulangi dari awal" };
  const name = (p: unknown) => (p === ME ? ME : personName(String(p ?? "")));
  const lines: SplitLine[] = [];
  for (const l of Array.isArray(input.lines) ? input.lines.slice(0, MAX_LINES) : []) {
    const price = wholeRupiah(l?.price);
    const people = [...new Set((Array.isArray(l?.people) ? l.people : []).map(name).filter(Boolean))];
    if (price === null) return { message: "Ada harga item yang tidak valid" };
    if (price > 0 && !people.length) return { message: "Pilih siapa yang memesan setiap item" };
    if (price > 0) lines.push({ name: String(l.name ?? "").slice(0, 60), price, people });
  }
  const extras = { service: wholeRupiah(input.service), tax: wholeRupiah(input.tax), discount: wholeRupiah(input.discount) };
  if (extras.service === null || extras.tax === null || extras.discount === null) return { message: "Service, pajak atau diskon tidak valid" };
  const { total, shares } = splitBill(lines, extras as { service: number; tax: number; discount: number });
  if (!total) return { message: "Total struk masih nol" };

  const [seen] = await sql`select 1 from transactions where dedupe_key like ${input.key + ":%"} limit 1`;
  if (seen) return { message: "Struk ini sudah pernah dicatat" };

  const payer = name(input.payer);
  const mine = shares.get(ME) ?? 0;
  const friends = [...shares].filter(([p, v]) => p !== ME && v > 0);
  const parsedAt = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input.occurred_at) ? fromWibInput(input.occurred_at) : null;
  const at = parsedAt && !isNaN(parsedAt.getTime()) ? parsedAt : new Date();
  const merchant = String(input.merchant ?? "").trim().slice(0, 80) || null;
  const note = String(input.note ?? "").trim().slice(0, 80) || null;
  const category = normalizeCategory("expense", input.category);
  const balances = await getAccountBalances();
  const accounts = balances.map((a) => a.name);
  const base = { merchant, category, needs_review: false, source: "manual", occurred_at: at };
  const rows: Record<string, unknown>[] = [];

  if (payer === ME) {
    const from = balances.find((a) => a.name === input.account && (a.kind === "cash" || a.kind === "credit"));
    if (!from) return { message: "Pilih rekening yang dipakai membayar" };
    if (mine) rows.push({ ...base, type: "expense", amount: mine, note, account: from.name, to_account: null, dedupe_key: `${input.key}:me` });
    for (const [friend, amount] of friends) {
      const debt = await resolveAccount(`Piutang ${friend}`, accounts);
      if (!debt) return { message: "Rekening sudah 20, hapus yang tidak terpakai dulu" };
      rows.push({
        ...base, type: "transfer", amount, category: "Pindah Dana", merchant: null,
        note: note ?? merchant ?? "Patungan", account: from.name, to_account: debt, dedupe_key: `${input.key}:${friend}`,
      });
    }
  } else {
    if (!payer) return { message: "Pilih siapa yang membayar" };
    // A friend paid, so it is spending now and cash leaves only when the user pays them back
    const debt = await resolveAccount(`Utang ${payer}`, accounts);
    if (!debt) return { message: "Rekening sudah 20, hapus yang tidak terpakai dulu" };
    if (mine) rows.push({ ...base, type: "expense", amount: mine, note, account: debt, to_account: null, dedupe_key: `${input.key}:me` });
  }
  if (!rows.length) return { message: "Tidak ada bagian yang perlu dicatat" };

  await sql.begin(async (t) => {
    for (const row of rows) await t`insert into transactions ${t(row)} on conflict (dedupe_key) do nothing`;
  });
  after(() => checkBudgetAlerts().catch((err) => console.error("budget alert failed", err)));
  revalidatePath("/", "layout");

  // Who to message next: the friends who owe the user, or the friend who paid
  const ledger = await getFriendDebts();
  const contact = (person: string): Contact => {
    const f = ledger.find((d) => d.person.toLowerCase() === person.toLowerCase());
    return { person, phone: f?.phone ?? null, net: f?.net ?? 0, open: f?.entries.map((e) => ({ note: e.note, amount: e.amount })) ?? [] };
  };
  if (payer !== ME) {
    const others = friends.filter(([p]) => p !== payer).map(([p]) => p);
    return {
      ok: true,
      message: `Bagian Anda ${rp(mine)} dicatat sebagai utang ke ${payer}${others.length ? `. Bagian ${others.join(" dan ")} urusan mereka dengan ${payer}` : ""}`,
      contacts: [contact(payer)],
    };
  }
  const owed = friends.map(([p, v]) => `${p} ${rp(v)}`).join(", ");
  const credit = await creditNotice(rows.map((r) => ({ type: String(r.type), account: String(r.account), occurred_at: at })));
  return { ok: true, message: `Bagian Anda ${rp(mine)}${owed ? `. Piutang: ${owed}` : ""}${credit}`, contacts: friends.map(([p]) => contact(p)) };
}

// Keeps a friend's WhatsApp number so bills can open their chat directly
export async function saveFriendPhone(person: string, raw: string): Promise<FormState & { phone?: string }> {
  await requireSession();
  const name = personName(person);
  const phone = normalizePhone(raw);
  if (!name) return { message: "Nama teman tidak valid" };
  if (!phone) return { message: "Nomor tidak valid, contoh 0812 3456 7890" };
  await sql`
    insert into friends (key, name, phone) values (${name.toLowerCase()}, ${name}, ${phone})
    on conflict (key) do update set name = excluded.name, phone = excluded.phone, updated_at = now()`;
  revalidatePath("/rencana");
  return { ok: true, message: "Nomor disimpan", phone };
}
