import "server-only";
import { sql } from "./db";
import { getDashboard, getNeedsReview, getSettings } from "./data";
import { getRecurring, occurrences } from "./schedule";
import { getBudgetStatus } from "./budgets";
import { notifyOnce } from "./push";
import { formatDate, formatPeriod, formatRp } from "./format";
import { getInsights } from "./insights";
import { backupDatabase } from "./backup";
import { periodOf, wibDate, wibDay, wibParts } from "./time";

const DAY = 24 * 3600_000;
const dateKey = (d: Date) => {
  const p = wibParts(d);
  return `${p.year}-${String(p.month + 1).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
};

/** Budget warnings at 80% and 100%, once per category per pay period. */
export async function checkBudgetAlerts(now = new Date()) {
  const start = dateKey(periodOf(now).start);
  for (const b of await getBudgetStatus(now)) {
    const level = b.ratio >= 1 ? 100 : b.ratio >= 0.8 ? 80 : 0;
    if (!level) continue;
    await notifyOnce(`budget:${b.category}:${start}:${level}`, {
      title: level === 100 ? `Batas ${b.category} terlampaui` : `${b.category} sudah ${Math.round(b.ratio * 100)}%`,
      body: `${formatRp(b.spent)} dari batas ${formatRp(b.limit)} periode ini`,
      url: "/",
    });
  }
}

/** Daily reminders: payday, debits due tomorrow, credit bills due soon, and entries waiting for details. */
export async function sendDailyReminders(now = new Date()) {
  const d = await getDashboard(now);
  const today = dateKey(now);

  if (dateKey(d.period.start) === today && d.hasSalary) {
    await notifyOnce(`pay:${today}`, { title: "Gaji masuk", body: `${formatRp(d.next.salary)} tercatat di ${(await getSettings()).salary_account}`, url: "/" });
  }

  // Report for the period that just ended, sent on payday.
  if (dateKey(d.period.start) === today) {
    const r = await getInsights(-1, now);
    if (r.total > 0) {
      const top = r.categories[0];
      await notifyOnce(`report:${dateKey(r.period.start)}`, {
        title: `Laporan ${formatPeriod(r.period)}`,
        body: `Keluar ${formatRp(r.total)}, sisa ${formatRp(r.left)}${top ? `, terbesar ${top.name}` : ""}`,
        url: "/analisis?p=-1",
      });
    }
  }

  const { year, month, day } = wibParts(now);
  const tomorrow = wibDate(year, month, day + 1);
  const credit = new Set(d.accounts.filter((a) => a.kind === "credit").map((a) => a.name));
  for (const r of await getRecurring(true)) {
    if (credit.has(r.account)) continue;
    for (const due of occurrences(r, tomorrow, new Date(tomorrow.getTime() + DAY))) {
      await notifyOnce(`rec:${r.id}:${dateKey(due)}`, {
        title: `Besok ${r.name} terpotong`,
        body: `${formatRp(r.amount)} dari ${r.account}`,
        url: "/atur/rutin",
      });
    }
  }

  for (const b of d.bills) {
    const days = wibDay(b.due) - wibDay(now);
    if (days !== 3 && days !== 1) continue;
    await notifyOnce(`bill:${b.account}:${dateKey(b.due)}:${days}`, {
      title: `Tagihan ${b.account} ${days === 1 ? "besok" : "3 hari lagi"}`,
      body: `${formatRp(b.amount)}, jatuh tempo ${formatDate(b.due)}`,
      url: "/",
    });
  }

  // Weekly backup on Sunday; a failure must not stop the reminders.
  if (wibParts(now).weekday === 0) await backupDatabase(now).catch((err) => console.error("backup failed", err));

  // Weekly nudge (Sunday) to compare balances with the bank, unless done in the last few days.
  if (wibParts(now).weekday === 0) {
    const settings = await getSettings();
    if (!settings.reconciled_at || wibDay(now) - wibDay(settings.reconciled_at) >= 5) {
      await notifyOnce(`reconcile:${today}`, {
        title: "Cek saldo minggu ini",
        body: "Cocokkan saldo app dengan bank supaya tetap akurat",
        url: "/atur/cek-saldo",
      });
    }
  }

  if (wibParts(now).weekday === 0) await remindOpenDebts(now);

  const review = await getNeedsReview();
  if (review.length > 0) {
    await notifyOnce(`review:${today}`, {
      title: `${review.length} catatan perlu dilengkapi`,
      body: "Tambahkan tempat dan sumber dananya",
      url: "/",
    });
  }

  await checkBudgetAlerts(now);
}

/** Evening nudge when nothing was written down today; automatic salary and debits do not count. */
export async function sendEveningReminder(now = new Date()) {
  const { year, month, day } = wibParts(now);
  const [row] = await sql<{ n: number }[]>`
    select count(*)::int as n from transactions
    where source in ('manual', 'ai', 'email') and created_at >= ${wibDate(year, month, day)}`;
  if (row.n > 0) return;
  await notifyOnce(`log:${dateKey(now)}`, {
    title: "Belum ada catatan hari ini",
    body: "Ada pengeluaran hari ini? Catat sekarang selagi ingat",
    url: "/",
  });
}

/** Money still owed between the user and friends, with the date each debt was last opened. */
export async function getOpenDebts() {
  const rows = await sql<{ name: string; kind: "owe" | "owed"; amount: number; account: string; to_account: string | null; occurred_at: Date }[]>`
    select a.name, a.kind, t.amount, t.account, t.to_account, t.occurred_at
    from accounts a join transactions t on t.account = a.name or t.to_account = a.name
    where a.kind in ('owe', 'owed')
    order by t.occurred_at, t.id`;
  const open = new Map<string, { kind: "owe" | "owed"; balance: number; since: Date }>();
  for (const r of rows) {
    const d = open.get(r.name) ?? { kind: r.kind, balance: 0, since: r.occurred_at };
    if (d.balance === 0) d.since = r.occurred_at;
    d.balance += r.to_account === r.name ? Number(r.amount) : -Number(r.amount);
    open.set(r.name, d);
  }
  return [...open.entries()]
    .filter(([, d]) => d.balance !== 0)
    .map(([name, d]) => ({ name: name.replace(/^(piutang|utang)\s+/i, ""), kind: d.kind, amount: Math.abs(d.balance), since: d.since }));
}

async function remindOpenDebts(now: Date) {
  const debts = await getOpenDebts();
  if (!debts.length) return;
  const line = (k: "owe" | "owed") =>
    debts.filter((d) => d.kind === k).map((d) => `${d.name} ${formatRp(d.amount)} (sejak ${formatDate(d.since)})`).join(", ");
  const owed = line("owed");
  const owe = line("owe");
  await notifyOnce(`debts:${dateKey(now)}`, {
    title: owed ? "Teman yang belum bayar" : "Utang yang belum dibayar",
    body: [owed && `Belum bayar: ${owed}`, owe && `Utang Anda: ${owe}`].filter(Boolean).join(". "),
    url: "/rencana",
  });
}
