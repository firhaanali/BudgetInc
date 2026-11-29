"use client";

import { useActionState } from "react";
import { saveBudgets } from "@/app/actions";
import { formatRp } from "@/lib/format";
import { Icon } from "./icons";

type Row = { category: string; limit: number | null; spent: number; average: number | null };

export function BudgetForm({ rows }: { rows: Row[] }) {
  const [state, action, pending] = useActionState(saveBudgets, undefined);
  return (
    <form action={action} className="space-y-4">
      <div className="card divide-y divide-line py-0">
        {rows.map((r) => (
          <label key={r.category} className="flex h-16 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-soft text-muted">
              <Icon name={r.category} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px]">{r.category}</span>
              <span className="block truncate text-xs text-muted">
                {r.average !== null ? `rata-rata ${formatRp(r.average)}` : `periode ini ${formatRp(r.spent)}`}
              </span>
            </span>
            <input
              name={`b:${r.category}`}
              inputMode="numeric"
              aria-label={`Batas ${r.category}`}
              placeholder="Tanpa batas"
              defaultValue={r.limit ? r.limit.toLocaleString("id-ID") : ""}
              className="h-9 w-32 rounded-lg border border-line bg-surface px-2.5 text-right text-[16px] tabular-nums outline-none focus:border-accent"
            />
          </label>
        ))}
      </div>
      <button className="btn w-full" disabled={pending}>{state?.ok && !pending ? "Tersimpan" : pending ? "Menyimpan…" : "Simpan"}</button>
    </form>
  );
}
