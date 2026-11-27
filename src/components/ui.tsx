import Link from "next/link";
import { formatDateTime, formatRp } from "@/lib/format";
import type { Tx } from "@/lib/data";

export function Money({ value, signed, className = "" }: { value: number; signed?: "income" | "expense"; className?: string }) {
  const color = signed === "income" ? "text-income" : signed === "expense" ? "text-expense" : "";
  const sign = signed === "income" ? "+" : signed === "expense" ? "−" : value < 0 ? "−" : "";
  return <span className={`tabular-nums ${color} ${className}`}>{sign}{formatRp(Math.abs(value))}</span>;
}

const SOURCE_LABEL: Record<Tx["source"], string> = {
  manual: "Manual",
  ai: "AI",
  email: "Email bank",
  recurring: "Otomatis",
  salary: "Gaji",
};

export function TxRow({ tx }: { tx: Tx }) {
  return (
    <Link href={`/transactions/${tx.id}`} className="flex items-center justify-between gap-3 py-3 active:opacity-70">
      <div className="min-w-0">
        <p className="truncate font-medium">{tx.note || tx.merchant || tx.category}</p>
        <p className="truncate text-xs text-muted">
          {tx.category} · {formatDateTime(tx.occurred_at)} · {SOURCE_LABEL[tx.source]}
        </p>
      </div>
      <Money value={tx.amount} signed={tx.type} className="shrink-0 font-medium" />
    </Link>
  );
}

export function PageTitle({ children, sub }: { children: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <header className="mb-5">
      <h1 className="text-2xl font-semibold tracking-tight">{children}</h1>
      {sub && <p className="mt-0.5 text-sm text-muted">{sub}</p>}
    </header>
  );
}

export function PageLoading() {
  return <p className="py-10 text-center text-sm text-muted">Memuat…</p>;
}
