"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { saveRecurring } from "@/app/actions";
import { EXPENSE_CATEGORIES } from "@/lib/categories";

const KINDS = [
  { value: "installment", label: "Cicilan", category: "Cicilan" },
  { value: "subscription", label: "Langganan", category: "Langganan" },
  { value: "bill", label: "Tagihan", category: "Tempat Tinggal" },
] as const;

export function RecurringForm({ currentMonth, accounts }: { currentMonth: string; accounts: string[] }) {
  const [state, action, pending] = useActionState(saveRecurring, undefined);
  const [kind, setKind] = useState<(typeof KINDS)[number]["value"]>("installment");
  const formRef = useRef<HTMLFormElement>(null);
  const defaultCategory = KINDS.find((k) => k.value === kind)!.category;

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-4 pt-4">
      <input type="hidden" name="kind" value={kind} />
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-soft p-1 text-sm">
        {KINDS.map((k) => (
          <button
            key={k.value}
            type="button"
            onClick={() => setKind(k.value)}
            className={`rounded-lg py-2 ${kind === k.value ? "bg-surface font-medium shadow-sm" : "text-muted"}`}
          >
            {k.label}
          </button>
        ))}
      </div>
      <div>
        <label className="label" htmlFor="r-name">Nama</label>
        <input id="r-name" name="name" className="field" placeholder={kind === "installment" ? "Cicilan motor" : kind === "subscription" ? "Netflix" : "Kos"} required />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="r-amount">Nominal</label>
          <input id="r-amount" name="amount" inputMode="numeric" className="field tabular-nums" required />
        </div>
        <div>
          <label className="label" htmlFor="r-day">Tanggal</label>
          <input id="r-day" name="day_of_month" type="number" min={1} max={31} className="field" required />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="r-cat">Kategori</label>
          <select id="r-cat" name="category" className="field" defaultValue={defaultCategory} key={kind}>
            {EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="r-acc">Dipotong dari</label>
          <select id="r-acc" name="account" className="field" defaultValue={accounts[0]}>
            {accounts.map((a) => <option key={a}>{a}</option>)}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="r-start">{kind === "installment" ? "Cicilan pertama" : "Mulai"}</label>
          <input id="r-start" name="start_month" type="month" className="field" defaultValue={currentMonth} required />
        </div>
        <div>
          <label className="label" htmlFor="r-end">{kind === "installment" ? "Cicilan terakhir" : "Berakhir"}</label>
          <input id="r-end" name="end_month" type="month" className="field" required={kind === "installment"} />
        </div>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="include_current" className="mt-1 accent-[var(--accent)]" defaultChecked />
        <span>Sudah terpotong periode ini, catat sekarang</span>
      </label>
      {state?.message && <p className={`text-sm ${state.ok ? "text-income" : "text-expense"}`}>{state.message}</p>}
      <button className="btn w-full" disabled={pending}>{pending ? "Menyimpan…" : "Tambah"}</button>
    </form>
  );
}
