import Link from "next/link";
import { Suspense } from "react";
import { requirePageSession } from "@/lib/session";
import { getDashboard, getNeedsReview } from "@/lib/data";
import { getBudgetStatus } from "@/lib/budgets";
import { CategoryBadge, Icon } from "@/components/icons";
import { getInsights } from "@/lib/insights";
import { formatDate, formatPeriod, formatRp } from "@/lib/format";
import { Money, PageLoading, Section, TxRow } from "@/components/ui";
import { QuickAdd } from "@/components/quick-add";

export default function HomePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  await requirePageSession();
  const [d, review, budgets] = await Promise.all([getDashboard(), getNeedsReview(), getBudgetStatus()]);
  // Right after payday, point to the report of the period that just ended.
  const report = d.elapsedDays <= 3 ? await getInsights(-1) : null;
  const setBalances = d.accounts.filter((b) => b.kind === "cash" && b.balance !== null);
  const billsByAccount = new Map<string, { amount: number; due: Date }>();
  for (const b of d.bills) {
    const cur = billsByAccount.get(b.account);
    billsByAccount.set(b.account, { amount: (cur?.amount ?? 0) + b.amount, due: cur?.due ?? b.due });
  }
  const totalBalance = setBalances.reduce((s, b) => s + b.balance!, 0);

  const reviewIds = new Set(review.map((t) => t.id));
  const recent = d.recent.filter((t) => !reviewIds.has(t.id));
  const day = d.elapsedDays;
  const used = d.income > 0 ? Math.min(1, (d.expense + d.invested) / d.income) : 0;
  const today = d.progress;

  return (
    <div className="space-y-6">
      <section className="hero p-5">
        <p className="text-sm text-white/70">{setBalances.length ? "Saldo" : "Sisa uang periode ini"}</p>
        <Money value={setBalances.length ? totalBalance : d.balance} className="mt-1 block text-[34px] leading-tight font-semibold tracking-tight" />
        <div className="mt-5 flex justify-between text-xs text-white/70 tabular-nums">
          <span>{formatPeriod(d.period)}</span>
          <span>gajian {formatDate(d.period.end)}</span>
        </div>
        <div className="relative mt-2 h-1.5 rounded-full bg-white/15" aria-hidden>
          <div className="h-1.5 rounded-full bg-white/80" style={{ width: `${used * 100}%` }} />
          <div className="absolute -top-1 h-3.5 w-0.5 rounded-full bg-[#9be3bf]" style={{ left: `calc(${today * 100}% - 1px)` }} />
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-2 text-xs">
          <div>
            <dt className="text-white/60">Masuk</dt>
            <dd className="mt-0.5 text-sm"><Money value={d.income} /></dd>
          </div>
          <div>
            <dt className="text-white/60">Keluar</dt>
            <dd className="mt-0.5 text-sm"><Money value={d.expense} /></dd>
          </div>
          <div>
            <dt className="text-white/60">Hari ke</dt>
            <dd className="mt-0.5 text-sm tabular-nums">{day} / {d.totalDays}</dd>
          </div>
        </dl>
      </section>

      {(!d.hasSalary || !setBalances.length) && <GetStarted salary={d.hasSalary} balances={setBalances.length > 0} />}

      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {setBalances.map((b) => (
          <Link key={b.name} href="/atur/rekening" className="w-32 shrink-0 rounded-2xl border border-line bg-surface px-3 py-3">
            <p className="truncate text-xs text-muted">{b.name}</p>
            <Money value={b.balance!} className="mt-1 block text-sm" />
          </Link>
        ))}
        {[...billsByAccount.entries()].map(([name, b]) => (
          <Link key={name} href="/atur/rekening" className="w-36 shrink-0 rounded-2xl border border-line bg-surface px-3 py-3">
            <p className="truncate text-xs text-muted">{name}</p>
            <Money value={b.amount} className="mt-1 block text-sm text-expense" />
            <p className="text-[11px] text-muted">tempo {formatDate(b.due)}</p>
          </Link>
        ))}
        {d.accounts
          .filter((a) => (a.kind === "owe" || a.kind === "owed") && a.balance)
          .map((a) => (
            <Link key={a.name} href="/rencana" className="w-36 shrink-0 rounded-2xl border border-line bg-surface px-3 py-3">
              <p className="truncate text-xs text-muted">{a.kind === "owe" ? a.name : `${a.name.replace(/^piutang\s+/i, "")} berutang`}</p>
              <Money value={Math.abs(a.balance!)} className={`mt-1 block text-sm ${a.kind === "owe" ? "text-expense" : "text-income"}`} />
            </Link>
          ))}
        {setBalances.length === 0 && (
          <Link href="/atur/rekening" className="flex h-[60px] shrink-0 items-center rounded-2xl border border-dashed border-line px-4 text-sm text-accent">
            Isi saldo rekening
          </Link>
        )}
      </div>

      {report && report.total > 0 && (
        <Link href="/analisis?p=-1" className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-soft text-muted">
            <Icon name="Investasi" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px]">Laporan {formatPeriod(report.period)}</span>
            <span className="block truncate text-xs text-muted">
              Keluar {formatRp(report.total)} · sisa {formatRp(report.left)}
              {report.categories[0] ? ` · terbesar ${report.categories[0].name}` : ""}
            </span>
          </span>
          <Icon name="chevron" className="h-4 w-4 text-muted" />
        </Link>
      )}

      <QuickAdd />

      {review.length > 0 && (
        <Section title={`Perlu dilengkapi · ${review.length}`}>
          <div className="card divide-y divide-line py-0">{review.map((t) => <TxRow key={t.id} tx={t} showDay />)}</div>
        </Section>
      )}

      {budgets.length > 0 && (
        <Section title="Batas periode ini" action={<Link href="/atur/batas" className="text-sm text-accent">Atur</Link>}>
          <div className="card divide-y divide-line py-0">
            {budgets.map((b) => {
              const over = b.ratio >= 1;
              return (
                <div key={b.category} className="flex items-center gap-3 py-3">
                  <CategoryBadge name={b.category} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="truncate">{b.category}</span>
                      <span className={`shrink-0 text-xs tabular-nums ${over ? "text-expense" : "text-muted"}`}>
                        {over ? `lewat ${formatRp(b.spent - b.limit)}` : `sisa ${formatRp(b.limit - b.spent)}`}
                      </span>
                    </div>
                    <div className="relative mt-2 h-1.5 rounded-full bg-soft" aria-label={`${Math.round(b.ratio * 100)}% dari batas`}>
                      <div className={`h-1.5 rounded-full ${over ? "bg-expense" : b.ratio > b.pace ? "bg-ink/70" : "bg-accent"}`} style={{ width: `${Math.min(1, b.ratio) * 100}%` }} />
                      <div className="absolute -top-0.5 h-2.5 w-0.5 rounded-full bg-ink/40" style={{ left: `calc(${b.pace * 100}% - 1px)` }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Section>
      )}

      <Section title="Terbaru" action={<Link href="/transactions" className="text-sm text-accent">Semua</Link>}>
        {recent.length === 0 ? (
          <p className="px-1 text-sm text-muted">Belum ada transaksi</p>
        ) : (
          <div className="card divide-y divide-line py-0">{recent.map((t) => <TxRow key={t.id} tx={t} showDay />)}</div>
        )}
      </Section>
    </div>
  );
}

function GetStarted({ salary, balances }: { salary: boolean; balances: boolean }) {
  const steps = [
    { done: salary, href: "/atur/rutin", label: "Isi gaji, tanggal gajian, dan rekening gaji" },
    { done: balances, href: "/atur/rekening", label: "Tambah rekening dan isi saldo sekarang" },
    { done: false, href: "/atur/rutin", label: "Tambah cicilan, kos, atau langganan bulanan (kalau ada)" },
  ];
  return (
    <Section title="Mulai di sini">
      <div className="card divide-y divide-line py-0">
        {steps.map((s, i) => (
          <Link key={i} href={s.href} className="flex min-h-14 items-center gap-3 py-3 text-[15px] active:bg-soft">
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs ${s.done ? "bg-income/15 text-income" : "bg-soft text-muted"}`}>
              {s.done ? <Icon name="check" className="h-4 w-4" /> : i + 1}
            </span>
            <span className={`flex-1 ${s.done ? "text-muted line-through" : ""}`}>{s.label}</span>
            <Icon name="chevron" className="h-4 w-4 text-muted" />
          </Link>
        ))}
      </div>
    </Section>
  );
}
