"use client";

import { useActionState, useEffect, useRef } from "react";
import { quickAdd } from "@/app/actions";

export function QuickAdd() {
  const [state, action, pending] = useActionState(quickAdd, undefined);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="card">
      <label htmlFor="quick" className="label">Catat cepat</label>
      <div className="flex gap-2">
        <input
          id="quick"
          name="text"
          className="field"
          placeholder="makan siang 25rb, bensin 30rb"
          autoComplete="off"
          enterKeyHint="send"
          disabled={pending}
        />
        <button className="btn shrink-0" disabled={pending}>{pending ? "…" : "Catat"}</button>
      </div>
      {state?.message && (
        <p className={`mt-2 text-sm ${state.ok ? "text-income" : "text-expense"}`} role="status">{state.message}</p>
      )}
    </form>
  );
}
