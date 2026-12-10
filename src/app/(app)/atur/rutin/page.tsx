import { Suspense } from "react";
import { requirePageSession } from "@/lib/session";
import { getRecurringOverview, getSettings } from "@/lib/data";
import { getAccountBalances } from "@/lib/accounts";
import { formatDate, formatMonth } from "@/lib/format";
import { monthKey, periodOf, wibParts } from "@/lib/time";
import { Money, PageLoading, PageTitle, Section } from "@/components/ui";
import { CategoryBadge } from "@/components/icons";
import { RecurringForm } from "@/components/recurring-form";
import { RecurringEditor, SalaryForm } from "@/components/client-bits";

export default function RutinPage() {
  return (
    <>
      <PageTitle back="/atur">Gaji & rutin</PageTitle>
      <Suspense fallback={<PageLoading />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  await requirePageSession();
  const now = new Date();
  const [items, settings, balances] = await Promise.all([getRecurringOverview(now), getSettings(), getAccountBalances()]);
  const accounts = balances.map((b) => b.name);
  const { year, month } = wibParts(now);
  const nextPay = periodOf(now).end;
  const monthly = items.filter((i) => i.r.active).reduce((s, i) => s + i.r.amount, 0);

  return (
    <div className="space-y-6">
      <Section title={`Gaji · berikutnya ${formatDate(nextPay)}, ${formatDate(periodOf(nextPay).end)}`}>
        <SalaryForm
          salary={settings.salary_amount}
          day={settings.payday_day}
          shift={settings.payday_shift}
          account={settings.salary_account}
          accounts={balances.filter((b) => b.kind === "cash").map((b) => b.name)}
        />
      </Section>

      <Section title="Potongan rutin" action={monthly > 0 ? <Money value={monthly} className="text-[13px] text-muted" /> : undefined}>
        <div className="card py-0">
          <div className="divide-y divide-line">
            {items.map(({ r, next, progress }) => (
              <details key={r.id} className="py-3">
                <summary className="flex cursor-pointer list-none items-center gap-3">
                  <CategoryBadge name={r.category} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-[15px]">{r.name}</p>
                      <Money value={r.amount} className="shrink-0 text-[15px]" />
                    </div>
                    <p className="truncate text-xs text-muted">
                      {next && next < now && <span className="text-expense">belum dibayar sejak {formatDate(next)} · </span>}
                      {progress
                        ? `${progress.paid}/${progress.total} · lunas ${formatMonth(new Date(`${r.end_month}T12:00:00+07:00`))}`
                        : next
                          ? next < now
                            ? `tgl ${r.day_of_month}`
                            : `berikutnya ${formatDate(next)}`
                          : `tgl ${r.day_of_month}`}
                      {` · ${r.account}`}
                    </p>
                    {progress && (
                      <div className="mt-1.5 h-1 rounded-full bg-soft">
                        <div className="h-1 rounded-full bg-accent" style={{ width: `${(progress.paid / progress.total) * 100}%` }} />
                      </div>
                    )}
                  </div>
                </summary>
                <RecurringEditor r={r} accounts={accounts} />
              </details>
            ))}
          </div>
          <details className={`py-3 ${items.length ? "border-t border-line" : ""}`}>
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm text-accent">+ Tambah</summary>
            <RecurringForm currentMonth={monthKey(year, month)} accounts={accounts} />
          </details>
        </div>
      </Section>
    </div>
  );
}
