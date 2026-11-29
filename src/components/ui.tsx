import Link from "next/link";
import { formatRp } from "@/lib/format";
import type { Tx } from "@/lib/data";

export function Money({ value, signed, className = "" }: { value: number; signed?: "income" | "expense"; className?: string }) {
  const color = signed === "income" ? "text-income" : "";
  const sign = signed === "income" ? "+" : value < 0 ? "−" : "";
  return <span className={`tabular-nums ${color} ${className}`}>{sign}{formatRp(Math.abs(value))}</span>;
}

const timeFmt = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short" });

export function TxRow({ tx, showDay }: { tx: Tx; showDay?: boolean }) {
  const when = showDay ? dayFmt.format(tx.occurred_at) : timeFmt.format(tx.occurred_at);
  if (tx.type === "transfer") {
    return (
      <Link href={`/transactions/${tx.id}`} className="flex h-14 items-center justify-between gap-3 transition-colors active:bg-soft">
        <div className="min-w-0">
          <p className="truncate">{tx.account ?? "?"} → {tx.to_account ?? "?"}</p>
          <p className="truncate text-xs text-muted">
            {[tx.note || "Pindah dana", when].join(" · ")}
            {tx.needs_review && <span className="text-accent"> · lengkapi</span>}
          </p>
        </div>
        <span className="shrink-0 text-muted tabular-nums">{formatRp(tx.amount)}</span>
      </Link>
    );
  }
  return (
    <Link href={`/transactions/${tx.id}`} className="flex h-14 items-center justify-between gap-3 transition-colors active:bg-soft">
      <div className="min-w-0">
        <p className="truncate">
          {tx.note || tx.category}
          {tx.merchant && <span className="text-muted"> · {tx.merchant}</span>}
        </p>
        <p className="truncate text-xs text-muted">
          {[tx.category, tx.account, when].filter(Boolean).join(" · ")}
          {tx.needs_review && <span className="text-accent"> · lengkapi</span>}
        </p>
      </div>
      <Money value={tx.amount} signed={tx.type === "income" ? "income" : "expense"} className="shrink-0" />
    </Link>
  );
}

export function PageTitle({ children, sub, action }: { children: React.ReactNode; sub?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <header className="mb-6 flex items-end justify-between gap-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{children}</h1>
        {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
      </div>
      {action}
    </header>
  );
}

export function Section({ title, action, children, id }: { title: string; action?: React.ReactNode; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="scroll-mt-6">
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="text-sm font-medium text-muted">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function PageLoading() {
  return <p className="py-12 text-center text-sm text-muted">Memuat…</p>;
}
