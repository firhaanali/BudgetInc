"use client";

import { useActionState, useState } from "react";
import { deleteTransaction, saveTransaction } from "@/app/actions";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, type TxType } from "@/lib/categories";

type Initial = {
  id?: number;
  type: TxType;
  amount?: number;
  category?: string;
  merchant?: string | null;
  note?: string | null;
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
          <label className="label" htmlFor="note">Keterangan</label>
          <input id="note" name="note" className="field" defaultValue={initial.note ?? ""} />
        </div>
        <div>
          <label className="label" htmlFor="merchant">Toko / penerima</label>
          <input id="merchant" name="merchant" className="field" defaultValue={initial.merchant ?? ""} />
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
