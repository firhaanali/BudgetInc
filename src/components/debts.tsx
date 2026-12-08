"use client";

import { useActionState, useState } from "react";
import { addDebt, settleDebt } from "@/app/actions";
import { EXPENSE_CATEGORIES } from "@/lib/categories";
import { formatRp } from "@/lib/format";
import { Icon } from "./icons";

type Debt = { name: string; kind: "owe" | "owed"; amount: number };

export function Debts({ debts, cash }: { debts: Debt[]; cash: string[] }) {
  return (
    <div className="card py-0">
      {debts.length > 0 && (
        <div className="divide-y divide-line">
          {debts.map((d) => <DebtRow key={d.name} debt={d} cash={cash} />)}
        </div>
      )}
      <details className={`py-3 ${debts.length ? "border-t border-line" : ""}`} open={debts.length === 0}>
        <summary className="cursor-pointer list-none text-sm text-accent">+ Catat utang atau piutang</summary>
        <AddDebt cash={cash} />
      </details>
    </div>
  );
}

function DebtRow({ debt, cash }: { debt: Debt; cash: string[] }) {
  const [state, action, pending] = useActionState(settleDebt, undefined);
  const owe = debt.kind === "owe";
  const person = debt.name.replace(/^(utang|piutang)\s+/i, "");
  return (
    <details className="py-3">
      <summary className="flex cursor-pointer list-none items-center gap-3">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${owe ? "bg-expense/15 text-expense" : "bg-income/15 text-income"}`}>
          <Icon name={owe ? "Transfer Keluar" : "Pemasukan Lain"} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px]">{owe ? `Utang ke ${person}` : `${person} berutang`}</span>
          <span className="block text-xs text-muted">{owe ? "Bayar saat sempat" : "Tagih saat sempat"}</span>
        </span>
        <span className={`shrink-0 text-[15px] tabular-nums ${owe ? "text-expense" : "text-income"}`}>{formatRp(debt.amount)}</span>
      </summary>
      <form action={action} className="space-y-2 pt-3 pl-12">
        <input type="hidden" name="name" value={debt.name} />
        <div className="flex gap-2">
          <input
            key={debt.amount}
            name="amount"
            aria-label={owe ? "Nominal dibayar" : "Nominal diterima"}
            inputMode="numeric"
            className="field h-9 w-32 shrink-0 text-sm tabular-nums"
            defaultValue={debt.amount.toLocaleString("id-ID")}
            required
          />
          <select name="account" aria-label={owe ? "Bayar dari" : "Masuk ke"} className="field h-9 min-w-0 flex-1 text-sm" defaultValue={cash[0]}>
            {cash.map((a) => <option key={a}>{a}</option>)}
          </select>
        </div>
        <button className="btn-sm w-full" disabled={pending}>{owe ? "Sudah dibayar" : "Sudah diterima"}</button>
        <p className="text-xs text-muted">Kurang dari sisa jadi cicilan. Lebihnya dicatat sebagai {owe ? "pengeluaran" : "pemasukan"}</p>
      </form>
      {state?.message && <p className={`pt-2 pl-12 text-sm ${state.ok ? "text-income" : "text-expense"}`}>{state.message}</p>}
    </details>
  );
}

function AddDebt({ cash }: { cash: string[] }) {
  const [state, action, pending] = useActionState(addDebt, undefined);
  const [owe, setOwe] = useState(true);
  return (
    <form action={action} className="space-y-2 pt-3" key={state?.ok ? state.message : "form"}>
      <input type="hidden" name="direction" value={owe ? "owe" : "owed"} />
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-soft p-1 text-sm">
        <button type="button" onClick={() => setOwe(true)} className={`rounded-lg py-1.5 ${owe ? "bg-seg font-medium shadow-sm" : "text-muted"}`}>
          Teman bayarin saya
        </button>
        <button type="button" onClick={() => setOwe(false)} className={`rounded-lg py-1.5 ${!owe ? "bg-seg font-medium shadow-sm" : "text-muted"}`}>
          Saya bayarin teman
        </button>
      </div>
      <div className="grid grid-cols-[1fr_128px] gap-2">
        <input name="person" aria-label="Nama teman" className="field" placeholder="Nama teman" maxLength={20} required />
        <input name="amount" aria-label="Nominal" inputMode="numeric" className="field tabular-nums" placeholder="Nominal" required />
      </div>
      <input name="note" aria-label="Untuk apa" className="field" placeholder="Untuk apa, misal makan" maxLength={80} />
      {owe ? (
        <select name="category" aria-label="Kategori" className="field" defaultValue="Makan & Minum">
          {EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      ) : (
        <select name="account" aria-label="Dari rekening" className="field" defaultValue={cash[0]}>
          {cash.map((a) => <option key={a}>{a}</option>)}
        </select>
      )}
      <p className="text-xs text-muted">
        {owe ? "Tercatat sebagai pengeluaran sekarang. Saldo baru terpotong saat Anda membayar teman" : "Saldo terpotong sekarang dan kembali saat teman membayar"}
      </p>
      {state?.message && <p className={`text-sm ${state.ok ? "text-income" : "text-expense"}`}>{state.message}</p>}
      <button className="btn w-full" disabled={pending}>{pending ? "Menyimpan…" : "Catat"}</button>
    </form>
  );
}
