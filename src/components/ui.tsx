import Link from "next/link";
import { formatRp } from "@/lib/format";
import type { Tx } from "@/lib/data";
import { CategoryBadge, Icon } from "./icons";

export function Money({ value, signed, className = "" }: { value: number; signed?: "income" | "expense"; className?: string }) {
  const color = signed === "income" ? "text-income" : "";
  const sign = signed === "income" ? "+" : value < 0 ? "−" : "";
  return <span className={`tabular-nums ${color} ${className}`}>{sign}{formatRp(Math.abs(value))}</span>;
}

const timeFmt = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short" });

export function TxRow({ tx, showDay }: { tx: Tx; showDay?: boolean }) {
  const when = showDay ? dayFmt.format(tx.occurred_at) : timeFmt.format(tx.occurred_at);
  const transfer = tx.type === "transfer";
  const title = transfer ? `${tx.account ?? "?"} → ${tx.to_account ?? "?"}` : tx.note || tx.category;
  const meta = transfer ? [tx.note, when] : [tx.merchant, tx.account, when];
  return (
    <Link href={`/transactions/${tx.id}`} className="flex h-16 items-center gap-3 transition-colors active:bg-soft">
      <CategoryBadge name={tx.category} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px]">{title}</p>
        <p className="truncate text-xs text-muted">
          {tx.needs_review ? <span className="text-accent">Lengkapi · </span> : null}
          {meta.filter(Boolean).join(" · ")}
        </p>
      </div>
      {transfer ? (
        <span className="shrink-0 text-[15px] text-muted tabular-nums">{formatRp(tx.amount)}</span>
      ) : (
        <Money value={tx.amount} signed={tx.type === "income" ? "income" : "expense"} className="shrink-0 text-[15px]" />
      )}
    </Link>
  );
}

export function PageTitle({ children, back }: { children: React.ReactNode; back?: string }) {
  return (
    <div className="mb-5 flex items-center gap-1">
      {back && (
        <Link href={back} aria-label="Kembali" className="-ml-2 flex h-9 w-9 items-center justify-center rounded-lg text-muted active:bg-soft">
          <Icon name="back" className="h-5 w-5" />
        </Link>
      )}
      <h1 className="text-xl font-semibold tracking-tight">{children}</h1>
    </div>
  );
}

export function Section({ title, action, children, id }: { title: string; action?: React.ReactNode; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="scroll-mt-6">
      <div className="mb-2 flex items-baseline justify-between px-1">
        <h2 className="text-[13px] font-medium text-muted">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** A tappable settings-style row: icon, label, value and chevron. */
export function NavRow({ href, icon, label, value, external }: { href: string; icon: string; label: string; value?: React.ReactNode; external?: boolean }) {
  // Downloads must be plain links so the browser fetches the file instead of client-side routing.
  const Tag = external ? "a" : Link;
  return (
    <Tag href={href} className="flex h-14 items-center gap-3 transition-colors active:bg-soft">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-soft text-muted">
        <Icon name={icon} />
      </span>
      <span className="flex-1 text-[15px]">{label}</span>
      {value && <span className="text-sm text-muted tabular-nums">{value}</span>}
      <Icon name="chevron" className="h-4 w-4 text-muted" />
    </Tag>
  );
}

export function PageLoading() {
  return <p className="py-12 text-center text-sm text-muted">Memuat…</p>;
}
