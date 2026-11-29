"use client";

import { useState, useTransition } from "react";
import { createBackupNow, type FormState } from "@/app/actions";

export function BackupButton() {
  const [state, setState] = useState<FormState>(undefined);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      <button className="btn w-full" disabled={pending} onClick={() => start(async () => setState(await createBackupNow()))}>
        {pending ? "Membuat…" : "Buat cadangan sekarang"}
      </button>
      {state?.message && <p className={`px-1 text-sm ${state.ok ? "text-income" : "text-expense"}`}>{state.message}</p>}
    </div>
  );
}
