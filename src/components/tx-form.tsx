"use client";

import { useActionState, useState } from "react";
import { deleteTransaction, saveTransaction } from "@/app/actions";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, type TxType } from "@/lib/categories";

type Initial = {
  id?: number;
  type: TxType;
  amount?: number;
  category?: string;
  note?: string | null;
  merchant?: string | null;
  account?: string | null;
  to_account?: string | null;
  occurred_at: string;
};

const TYPES = [
  { value: "expense", label: "Keluar" },
  { value: "income", label: "Masuk" },
  { value: "transfer", label: "Pindah" },
] as const;

export function TxForm({ initial, accounts }: { initial: Initial; accounts: string[] }) {
  const [state, action, pending] = useActionState(saveTransaction, undefined);
  const [type, setType] = useState<TxType>(initial.type);
  const categories = type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  // Keep accounts that were deleted later so editing an old transaction does not drop them.
  const options = [...new Set([...accounts, initial.account, initial.to_account].filter((a): a is string => Boolean(a)))];

  return (
    <div className="space-y-4">
      <form action={action} className="space-y-4">
        {initial.id && <input type="hidden" name="id" value={initial.id} />}
        <input type="hidden" name="type" value={type} />
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-soft p-1 text-sm">
          {TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => setType(t.value)}
              className={`rounded-lg py-2 ${type === t.value ? "bg-surface font-medium shadow-sm" : "text-muted"}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div>
          <label className="label" htmlFor="amount">Nominal (Rp)</label>
          <input id="amount" name="amount" inputMode="numeric" className="field text-lg tabular-nums" defaultValue={initial.amount ?? ""} required />
        </div>
        {type !== "transfer" && (
          <div>
            <label className="label" htmlFor="category">Kategori</label>
            <select id="category" name="category" className="field" defaultValue={initial.category} key={type}>
              {categories.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
        )}
        <div>
          <label className="label" htmlFor="note">Untuk apa</label>
          <input id="note" name="note" className="field" placeholder={type === "transfer" ? "Tarik tunai" : "Makan siang"} defaultValue={initial.note ?? ""} />
        </div>
        {type !== "transfer" && (
          <div>
            <label className="label" htmlFor="merchant">{type === "income" ? "Dari" : "Di mana"}</label>
            <input id="merchant" name="merchant" className="field" placeholder={type === "income" ? "Kantor" : "Warteg Bahari"} defaultValue={initial.merchant ?? ""} />
          </div>
        )}
        <AccountPicker
          name="account"
          label={type === "income" ? "Masuk ke" : type === "transfer" ? "Dari rekening" : "Sumber dana"}
          options={options}
          initial={initial.account}
        />
        {type === "transfer" && <AccountPicker name="to_account" label="Ke rekening" options={options} initial={initial.to_account} />}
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

function AccountPicker({ name, label, options, initial }: { name: string; label: string; options: string[]; initial?: string | null }) {
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="flex flex-wrap gap-2 text-sm">
        {options.map((a) => (
          <label key={a} className="cursor-pointer">
            <input type="radio" name={name} value={a} defaultChecked={initial === a} className="peer sr-only" />
            <span className="block rounded-lg border border-line px-3 py-2 text-muted peer-checked:border-accent peer-checked:bg-accent peer-checked:text-accent-ink peer-focus-visible:ring-2 peer-focus-visible:ring-accent/40">
              {a}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
