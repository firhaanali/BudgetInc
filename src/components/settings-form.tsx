"use client";

import { useActionState } from "react";
import { saveSettings } from "@/app/actions";

export function SettingsForm({ salary }: { salary: number }) {
  const [state, action, pending] = useActionState(saveSettings, undefined);
  return (
    <form action={action} className="card space-y-3">
      <div>
        <label className="label" htmlFor="salary">Gaji bersih per bulan (Rp)</label>
        <input id="salary" name="salary_amount" inputMode="numeric" className="field tabular-nums" defaultValue={salary || ""} />
        <p className="mt-1.5 text-xs text-muted">
          Tercatat otomatis tiap tanggal 25 jam 02.00 WIB, maju ke Jumat kalau tanggal 25 jatuh di akhir pekan.
        </p>
      </div>
      {state?.message && <p className="text-sm text-income">{state.message}</p>}
      <button className="btn w-full" disabled={pending}>{pending ? "Menyimpan…" : "Simpan"}</button>
    </form>
  );
}
