"use client";

import { useActionState } from "react";
import { unlock } from "@/app/actions";

export default function LockedPage() {
  const [state, action, pending] = useActionState(unlock, undefined);
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
      <h1 className="text-2xl font-semibold tracking-tight">BudgetInc</h1>
      <p className="mt-1 text-sm text-muted">Buka lewat link akses, atau tempel kuncinya di sini</p>
      <form action={action} className="mt-6 space-y-3">
        <input name="key" type="password" autoComplete="off" className="field" placeholder="Kunci akses" required />
        {state?.message && <p className="text-sm text-expense">{state.message}</p>}
        <button className="btn w-full" disabled={pending}>Buka</button>
      </form>
    </main>
  );
}
