"use client";

import { useActionState, useEffect, useRef } from "react";
import { saveInvestment } from "@/app/actions";

export function InvestmentForm({ target }: { target: number | null }) {
  const [state, action, pending] = useActionState(saveInvestment, undefined);
  const valueRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state?.ok && valueRef.current) valueRef.current.value = "";
  }, [state]);

  return (
    <form action={action} className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="label">Nilai di app investasi</span>
          <input ref={valueRef} name="value" inputMode="numeric" className="field tabular-nums" placeholder="Nilai sekarang" />
        </label>
        <label className="block">
          <span className="label">Target</span>
          <input name="target" inputMode="numeric" className="field tabular-nums" placeholder="Tanpa target" defaultValue={target ? target.toLocaleString("id-ID") : ""} />
        </label>
      </div>
      <button className="btn-sm w-full" disabled={pending}>{state?.ok && !pending ? "Tersimpan" : "Simpan"}</button>
    </form>
  );
}
