"use client";

import { useActionState, useState } from "react";
import { deleteTransaction, saveTransaction } from "@/app/actions";
import { ACCOUNTS, EXPENSE_CATEGORIES, INCOME_CATEGORIES, type TxType } from "@/lib/categories";

type Initial = {
  id?: number;
  type: TxType;
  amount?: number;
  category?: string;
  note?: string | null;
  merchant?: string | null;
  account?: string | null;
  occurred_at: string;
};

export function TxForm({ initial }: { initial: Initial }) {
  const [state, action, pending] = useActionState(saveTransaction, undefined);
  const [type, setType] = useState<TxType>(initial.type);
  const categories = type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <div className="space-y-4">
      <form action={action} className="space-y-4">
        {initial.id && <input type="hidden" name="id" value={initial.id} />}
        <input type="hidden" name="type" value={type} />
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-soft p-1 text-sm">
          {(["expense", "income"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setType(t)}
              className={`rounded-lg py-2 ${type === t ? "bg-surface font-medium shadow-sm" : "text-muted"}`}
            >
              {t === "expense" ? "Pengeluaran" : "Pemasukan"}
            </button>
          ))}
        </div>
        <div>
          <label className="label" htmlFor="amount">Nominal (Rp)</label>
          <input id="amount" name="amount" inputMode="numeric" className="field text-lg tabular-nums" defaultValue={initial.amount ?? ""} required />
        </div>
        <div>
          <label className="label" htmlFor="category">Kategori</label>
          <select id="category" name="category" className="field" defaultValue={initial.category} key={type}>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="note">Untuk apa</label>
          <input id="note" name="note" className="field" placeholder="Makan siang" defaultValue={initial.note ?? ""} />
        </div>
        <div>
          <label className="label" htmlFor="merchant">{type === "income" ? "Dari" : "Di mana"}</label>
          <input id="merchant" name="merchant" className="field" placeholder={type === "income" ? "Kantor" : "Warteg Bahari"} defaultValue={initial.merchant ?? ""} />
        </div>
        <div>
          <span className="label">{type === "income" ? "Masuk ke" : "Sumber dana"}</span>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-soft p-1 text-sm">
            {ACCOUNTS.map((a) => (
              <label key={a} className="cursor-pointer">
                <input type="radio" name="account" value={a} defaultChecked={initial.account === a} className="peer sr-only" />
                <span className="block rounded-lg py-2 text-center text-muted peer-checked:bg-surface peer-checked:font-medium peer-checked:text-ink peer-checked:shadow-sm">
                  {a === "Rekening Payroll" ? "Payroll" : a}
                </span>
              </label>
            ))}
          </div>
        </div>
        <div>
          <label className="label" htmlFor="occurred_at">Waktu</label>
          <input id="occurred_at" name="occurred_at" type="datetime-local" className="field" defaultValue={initial.occurred_at} required />
        </div>
        {state?.message && <p className="text-sm text-expense">{state.message}</p>}
        <button className="btn w-full" disabled={pending}>{pending ? "Menyimpan…" : "Simpan"}</button>
      </form>
      {initial.id && (
        <form action={deleteTransaction} onSubmit={(e) => { if (!confirm("Hapus transaksi ini?")) e.preventDefault(); }}>
          <input type="hidden" name="id" value={initial.id} />
          <button className="btn-ghost w-full text-expense">Hapus</button>
        </form>
      )}
    </div>
  );
}
