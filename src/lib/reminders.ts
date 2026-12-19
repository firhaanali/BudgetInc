import "server-only";
import { sql } from "./db";
import { getFriendDebts } from "./debts";
import { getDashboard, getNeedsReview, getSettings } from "./data";
import { getRecordedSalaries, getRecurring, occurrences } from "./schedule";
import { getBudgetStatus } from "./budgets";
import { notifyOnce } from "./push";
import { formatDate, formatPeriod, formatRp } from "./format";
import { getInsights } from "./insights";
import { backupDatabase } from "./backup";
import { periodOf, salaryFor, wibDate, wibDateKey, wibDay, wibParts } from "./time";

const DAY = 24 * 3600_000;
const REPORT_LATE_DAYS = 2;

// Warns at 80% and 100%, once per category per pay period
export async function checkBudgetAlerts(now = new Date()) {
  const start = wibDateKey(periodOf(now).start);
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

// Payday, debits due tomorrow, bills due soon and entries waiting for details
export async function sendDailyReminders(now = new Date()) {
  const d = await getDashboard(now);
  const today = wibDateKey(now);

  // Only for the salary the app writes itself. A real one the user recorded needs no announcement
  if (wibDateKey(d.period.start) === today && d.hasSalary && !salaryFor(d.period.start, await getRecordedSalaries())) {
    await notifyOnce(`pay:${today}`, { title: "Gaji masuk", body: `${formatRp(d.next.salary)} tercatat di ${(await getSettings()).salary_account}`, url: "/" });
  }

  // Report for the period that just ended. A salary recorded after the morning run starts the period that same day,
  // so the next runs still send it
  if (wibDay(now) - wibDay(d.period.start) <= REPORT_LATE_DAYS) {
    const r = await getInsights(-1, now);
    if (r.total > 0) {
      const top = r.categories[0];
      await notifyOnce(`report:${wibDateKey(r.period.start)}`, {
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
      await notifyOnce(`rec:${r.id}:${wibDateKey(due)}`, {
        title: r.autopay ? `Besok ${r.name} terpotong` : `Besok jatuh tempo ${r.name}`,
        body: `${formatRp(r.amount)} dari ${r.account}`,
        url: "/atur/rutin",
      });
    }
  }

  for (const b of d.bills) {
    const days = wibDay(b.due) - wibDay(now);
    if (days !== 3 && days !== 1) continue;
    await notifyOnce(`bill:${b.account}:${wibDateKey(b.due)}:${days}`, {
      title: `Tagihan ${b.account} ${days === 1 ? "besok" : "3 hari lagi"}`,
      body: `${formatRp(b.amount)}, jatuh tempo ${formatDate(b.due)}`,
      url: "/",
    });
  }

  // Weekly backup on Sunday. A failure must not stop the reminders
  if (wibParts(now).weekday === 0) await backupDatabase(now).catch((err) => console.error("backup failed", err));

  // Sunday nudge to compare balances with the bank, unless done in the last few days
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

// Evening nudge when nothing was written today. Automatic salary and debits do not count
export async function sendEveningReminder(now = new Date()) {
  const { year, month, day } = wibParts(now);
  const [row] = await sql<{ n: number }[]>`
    select count(*)::int as n from transactions
    where source in ('manual', 'ai', 'email') and created_at >= ${wibDate(year, month, day)}`;
  if (row.n > 0) return;
  await notifyOnce(`log:${wibDateKey(now)}`, {
    title: "Belum ada catatan hari ini",
    body: "Ada pengeluaran hari ini? Catat sekarang selagi ingat",
    url: "/",
  });
}

async function remindOpenDebts(now: Date) {
  const debts = (await getFriendDebts()).filter((d) => d.net !== 0);
  if (!debts.length) return;
  const line = (owing: boolean) =>
    debts
      .filter((d) => d.net < 0 === owing)
      .map((d) => `${d.person} ${formatRp(Math.abs(d.net))} (sejak ${formatDate(d.entries[0]?.at ?? now)})`)
      .join(", ");
  const owed = line(false);
  const owe = line(true);
  await notifyOnce(`debts:${wibDateKey(now)}`, {
    title: owed ? "Teman yang belum bayar" : "Utang yang belum dibayar",
    body: [owed && `Belum bayar: ${owed}`, owe && `Utang Anda: ${owe}`].filter(Boolean).join(". "),
    url: "/rencana",
  });
}
