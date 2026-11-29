"use client";

import { useActionState, useEffect, useRef } from "react";
import { addWish } from "@/app/actions";

export function WishForm() {
  const [state, action, pending] = useActionState(addWish, undefined);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-3">
      <div className="flex gap-2">
        <input name="name" aria-label="Barang" className="field" placeholder="Nama barang" maxLength={80} autoComplete="off" />
        <input name="price" aria-label="Harga" inputMode="numeric" className="field w-32 shrink-0 tabular-nums" placeholder="Harga" />
      </div>
      <div className="flex items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="need" className="accent-[var(--accent)]" />
          <span className="text-muted">Kebutuhan</span>
        </label>
        <button className="btn-sm shrink-0 px-4" disabled={pending}>Tambah</button>
      </div>
      {state?.message && !state.ok && <p className="text-sm text-expense">{state.message}</p>}
    </form>
  );
}
