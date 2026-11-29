import Link from "next/link";
import { formatPeriod } from "@/lib/format";
import type { Period } from "@/lib/time";

type View = "transactions" | "analisis";

/** Shared header for the history views: period stepper, view switch and the payday-to-payday bar. */
export function PeriodHeader({ period, offset, view, now }: { period: Period; offset: number; view: View; now: Date }) {
  const href = (v: View, o: number) => `/${v}${o ? `?p=${o}` : ""}`;
  const progress = Math.min(1, Math.max(0, (now.getTime() - period.start.getTime()) / (period.end.getTime() - period.start.getTime())));

  return (
    <header className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Arrow href={href(view, offset - 1)} label="Periode sebelumnya" d="M15 6l-6 6 6 6" />
          <h1 className="text-xl font-semibold tracking-tight tabular-nums">{formatPeriod(period)}</h1>
          <Arrow href={offset < 0 ? href(view, offset + 1) : undefined} label="Periode berikutnya" d="M9 6l6 6-6 6" />
        </div>
        <Link href="/transactions/new" aria-label="Tambah transaksi" className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-accent-ink transition-opacity active:opacity-80">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </Link>
      </div>
      <div className="relative h-1 rounded-full bg-soft" aria-hidden>
        <div className="h-1 rounded-full bg-ink/30" style={{ width: `${progress * 100}%` }} />
        {progress < 1 && <div className="absolute -top-1 h-3 w-0.5 rounded-full bg-accent" style={{ left: `calc(${progress * 100}% - 1px)` }} />}
      </div>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-soft p-1 text-sm">
        {(["transactions", "analisis"] as const).map((v) => (
          <Link
            key={v}
            href={href(v, offset)}
            className={`rounded-lg py-2 text-center transition-colors ${view === v ? "bg-surface font-medium shadow-sm" : "text-muted"}`}
          >
            {v === "transactions" ? "Transaksi" : "Analisis"}
          </Link>
        ))}
      </div>
    </header>
  );
}

function Arrow({ href, label, d }: { href?: string; label: string; d: string }) {
  const icon = (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
  if (!href) return <span className="flex h-9 w-9 items-center justify-center text-line">{icon}</span>;
  return (
    <Link href={href} aria-label={label} className="flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors active:bg-soft">
      {icon}
    </Link>
  );
}
