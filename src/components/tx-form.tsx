"use client";

import { useActionState, useState } from "react";
import { deleteTransaction, saveTransaction } from "@/app/actions";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, type TxType } from "@/lib/categories";
import { Icon } from "./icons";
import { DateTimePicker } from "./date-picker";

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
  source?: string;
  recurring_id?: number | null;
};

const TYPES = [
  { value: "expense", label: "Keluar" },
  { value: "income", label: "Masuk" },
  { value: "transfer", label: "Pindah" },
] as const;

const SHORT: Record<string, string> = {
  "Makan & Minum": "Makan",
  "Tempat Tinggal": "Tinggal",
  "Transfer Keluar": "Transfer",
  "Pemasukan Lain": "Lainnya",
  Transportasi: "Transport",
};

export function TxForm({
  initial,
  accounts,
  today,
  paydays,
  recurring = [],
}: {
  initial: Initial;
  accounts: string[];
  today: string;
  paydays: string[];
  recurring?: { id: number; name: string }[];
}) {
  const [state, action, pending] = useActionState(saveTransaction, undefined);
  const [type, setType] = useState<TxType>(initial.type);
  const categories: readonly string[] = type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const [category, setCategory] = useState(initial.category && categories.includes(initial.category) ? initial.category : categories[0]);
  // Keep accounts that were deleted later so editing an old transaction does not drop them
  const options = [...new Set([...accounts, initial.account, initial.to_account].filter((a): a is string => Boolean(a)))];
  // Money a friend owes only moves through transfers, so it is no account to pay or receive with
  const payWith = type === "transfer" ? options : options.filter((a) => !/^piutang\b/i.test(a) || a === initial.account);

  const pickType = (t: TxType) => {
    setType(t);
    const list: readonly string[] = t === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!list.includes(category)) setCategory(list[0]);
  };

  return (
    <div className="space-y-4">
      <form action={action} className="space-y-5">
        {initial.id && <input type="hidden" name="id" value={initial.id} />}
        <input type="hidden" name="type" value={type} />
        <input type="hidden" name="category" value={category} />

        <div className="grid grid-cols-3 gap-1 rounded-xl bg-soft p-1 text-sm">
          {TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => pickType(t.value)}
              className={`rounded-lg py-1.5 transition-colors ${type === t.value ? "bg-seg font-medium shadow-sm" : "text-muted"}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-baseline gap-2 border-b border-line pb-2">
          <span className="text-lg text-muted">Rp</span>
          <input
            name="amount"
            aria-label="Nominal"
            inputMode="numeric"
            placeholder="0"
            className="w-full bg-transparent text-[32px] font-semibold tracking-tight tabular-nums outline-none"
            defaultValue={initial.amount ? initial.amount.toLocaleString("id-ID") : ""}
            required
          />
        </div>

        {type !== "transfer" && (
          <div className="grid grid-cols-4 gap-2">
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] transition-colors ${
                  category === c ? "bg-accent text-accent-ink" : "bg-surface text-muted ring-1 ring-line"
                }`}
              >
                <Icon name={c} />
                <span className="w-full truncate px-1">{SHORT[c] ?? c}</span>
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <input name="note" aria-label="Untuk apa" className="field" placeholder={type === "transfer" ? "Tarik tunai" : "Untuk apa"} defaultValue={initial.note ?? ""} />
          {type !== "transfer" ? (
            <input name="merchant" aria-label={type === "income" ? "Dari" : "Di mana"} className="field" placeholder={type === "income" ? "Dari" : "Di mana"} defaultValue={initial.merchant ?? ""} />
          ) : (
            <span />
          )}
        </div>

        <AccountPicker name="account" label={type === "income" ? "Masuk ke" : type === "transfer" ? "Dari" : "Pakai"} options={payWith} initial={initial.account} />
        {type === "transfer" && <AccountPicker name="to_account" label="Ke" options={options} initial={initial.to_account} />}

        <DateTimePicker name="occurred_at" value={initial.occurred_at} today={today} paydays={paydays} />

        {/* Debits the scheduler wrote stay tied to their month */}
        {type === "expense" && initial.id && initial.source !== "recurring" && recurring.length > 0 && (
          <label className="flex items-center gap-3">
            <span className="w-12 shrink-0 text-xs text-muted">Rutin</span>
            <select name="recurring" aria-label="Pembayaran rutin" className="field h-9 min-w-0 flex-1 text-sm" defaultValue={initial.recurring_id ?? ""}>
              <option value="">Bukan pembayaran rutin</option>
              {recurring.map((r) => (
                <option key={r.id} value={r.id}>Bayar {r.name}</option>
              ))}
            </select>
          </label>
        )}

        {state?.message && <p className="text-sm text-expense">{state.message}</p>}
        <button className="btn w-full" disabled={pending}>{pending ? "Menyimpan…" : "Simpan"}</button>
      </form>
      {initial.id && (
        <form action={deleteTransaction} onSubmit={(e) => { if (!confirm("Hapus transaksi ini?")) e.preventDefault(); }}>
          <input type="hidden" name="id" value={initial.id} />
          <button className="w-full py-2 text-sm text-expense">Hapus transaksi</button>
        </form>
      )}
    </div>
  );
}

function AccountPicker({ name, label, options, initial }: { name: string; label: string; options: string[]; initial?: string | null }) {
  return (
    <fieldset className="flex min-w-0 items-start gap-3">
      <legend className="sr-only">{label}</legend>
      <span aria-hidden className="w-12 shrink-0 pt-1.5 text-xs text-muted">{label}</span>
      <div className="no-scrollbar -mr-4 flex flex-1 gap-2 overflow-x-auto pr-4">
        {options.map((a) => (
          <label key={a} className="relative shrink-0 cursor-pointer">
            <input type="radio" name={name} value={a} defaultChecked={initial === a} className="peer sr-only" />
            <span className="chip peer-checked:border-accent peer-checked:bg-accent peer-checked:text-accent-ink peer-focus-visible:ring-2 peer-focus-visible:ring-accent/40">
              {a}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
