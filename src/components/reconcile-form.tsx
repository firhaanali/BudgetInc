"use client";

import { useActionState } from "react";
import { reconcileBalances } from "@/app/actions";
import { formatRp } from "@/lib/format";

export function ReconcileForm({ accounts }: { accounts: { name: string; balance: number }[] }) {
  const [state, action, pending] = useActionState(reconcileBalances, undefined);
  return (
    <form action={action} className="space-y-4" key={state?.ok ? state.message : "form"}>
      <div className="card divide-y divide-line py-0">
        {accounts.map((a) => (
          <label key={a.name} className="flex h-16 items-center gap-3">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px]">{a.name}</span>
              <span className="block text-xs text-muted tabular-nums">di app {formatRp(a.balance)}</span>
            </span>
            <input
              name={`real:${a.name}`}
              inputMode="numeric"
              aria-label={`Saldo asli ${a.name}`}
              placeholder="Saldo asli"
              className="h-9 w-36 rounded-lg border border-line bg-surface px-2.5 text-right text-[16px] tabular-nums outline-none focus:border-accent"
            />
          </label>
        ))}
      </div>
      {state?.message && <p className={`px-1 text-sm ${state.ok ? "text-income" : "text-expense"}`}>{state.message}</p>}
      <button className="btn w-full" disabled={pending}>{pending ? "Menyimpan…" : "Cocokkan"}</button>
    </form>
  );
}
