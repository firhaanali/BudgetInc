"use client";

import { useActionState, useState } from "react";
import { saveRecurring } from "@/app/actions";
import { EXPENSE_CATEGORIES } from "@/lib/categories";
import { MonthPicker } from "./date-picker";

const KINDS = [
  { value: "installment", label: "Cicilan", category: "Cicilan" },
  { value: "subscription", label: "Langganan", category: "Langganan" },
  { value: "bill", label: "Tagihan", category: "Tempat Tinggal" },
] as const;

export function RecurringForm({ currentMonth, accounts }: { currentMonth: string; accounts: string[] }) {
  const [state, action, pending] = useActionState(saveRecurring, undefined);
  const [kind, setKind] = useState<(typeof KINDS)[number]["value"]>("installment");
  const [autopay, setAutopay] = useState(false);
  const installment = kind === "installment";

  return (
    // Remount after each successful save so every field, including the month pickers, starts empty again
    <form action={action} className="space-y-3 pt-3" key={state?.ok ? state.message : "form"}>
      <input type="hidden" name="kind" value={kind} />
      <div className="flex gap-2">
        {KINDS.map((k) => (
          <button key={k.value} type="button" className="chip" data-on={kind === k.value} onClick={() => setKind(k.value)}>
            {k.label}
          </button>
        ))}
      </div>
      <input name="name" aria-label="Nama" className="field" placeholder={installment ? "Cicilan motor" : kind === "subscription" ? "Netflix" : "Kos"} required />
      <div className="grid grid-cols-[1fr_88px] gap-2">
        <input name="amount" aria-label="Nominal" inputMode="numeric" className="field tabular-nums" placeholder="Nominal" required />
        <input name="day_of_month" aria-label="Tanggal potong" type="number" min={1} max={31} className="field" placeholder="Tgl" required />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <select name="category" aria-label="Kategori" className="field" defaultValue={KINDS.find((k) => k.value === kind)!.category} key={kind}>
          {EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select name="account" aria-label="Dipotong dari" className="field" defaultValue={accounts[0]}>
          {accounts.map((a) => <option key={a}>{a}</option>)}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <span className="label">{installment ? "Cicilan pertama" : "Mulai"}</span>
          <MonthPicker name="start_month" value={currentMonth} />
        </div>
        <div>
          <span className="label">{installment ? "Cicilan terakhir" : "Berakhir"}</span>
          <MonthPicker name="end_month" value="" optional={!installment} placeholder={installment ? "Pilih" : "Tanpa batas"} />
        </div>
      </div>
      <AutopayField checked={autopay} onChange={setAutopay} />
      {autopay && (
        <label className="flex items-center gap-2 text-sm text-muted">
          <input type="checkbox" name="include_current" className="accent-[var(--accent)]" defaultChecked />
          Sudah terpotong periode ini
        </label>
      )}
      {state?.message && <p className={`text-sm ${state.ok ? "text-income" : "text-expense"}`}>{state.message}</p>}
      <button className="btn w-full" disabled={pending}>{pending ? "Menyimpan…" : "Tambah"}</button>
    </form>
  );
}

export function AutopayField({ checked, onChange, defaultChecked }: { checked?: boolean; onChange?: (v: boolean) => void; defaultChecked?: boolean }) {
  return (
    <label className="flex items-start gap-2 text-sm">
      <input
        type="checkbox"
        name="autopay"
        className="mt-0.5 accent-[var(--accent)]"
        checked={checked}
        defaultChecked={defaultChecked}
        onChange={onChange && ((e) => onChange(e.target.checked))}
      />
      <span>
        Terpotong otomatis
        <span className="block text-xs text-muted">Centang untuk langganan kartu/PayLater atau autodebet. Kalau Anda bayar sendiri, biarkan kosong: pembayaran yang Anda catat akan dihubungkan ke tagihan bulannya</span>
      </span>
    </label>
  );
}
