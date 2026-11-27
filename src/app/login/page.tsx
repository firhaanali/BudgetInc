"use client";

import { useActionState } from "react";
import { login } from "@/app/actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
      <h1 className="text-3xl font-semibold tracking-tight">BudgetInc</h1>
      <p className="mt-1 text-sm text-muted">Masukkan passcode untuk membuka.</p>
      <form action={action} className="mt-6 space-y-3">
        <input name="passcode" type="password" inputMode="numeric" autoComplete="current-password" className="field" autoFocus required />
        {state?.message && <p className="text-sm text-expense">{state.message}</p>}
        <button className="btn w-full" disabled={pending}>{pending ? "…" : "Buka"}</button>
      </form>
    </main>
  );
}
