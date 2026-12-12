"use client";

import { useActionState, useState } from "react";
import { addDebt, settleDebt } from "@/app/actions";
import { EXPENSE_CATEGORIES } from "@/lib/categories";
import { formatRp } from "@/lib/format";
import { Icon } from "./icons";
import { WhatsAppSend } from "./whatsapp-send";
import { debtMessage } from "@/lib/whatsapp";

type Entry = { at: Date; note: string; amount: number };
type Friend = { person: string; net: number; owed: number; owe: number; entries: Entry[]; phone?: string | null };

const day = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short" });

export function Debts({ debts, cash }: { debts: Friend[]; cash: string[] }) {
  return (
    <div className="card py-0">
      {debts.length > 0 && (
        <div className="divide-y divide-line">
          {debts.map((d) => <DebtRow key={d.person} debt={d} cash={cash} />)}
        </div>
      )}
      <details className={`py-3 ${debts.length ? "border-t border-line" : ""}`} open={debts.length === 0}>
        <summary className="cursor-pointer list-none text-sm text-accent">+ Catat utang atau piutang</summary>
        <AddDebt cash={cash} />
      </details>
    </div>
  );
}

function DebtRow({ debt, cash }: { debt: Friend; cash: string[] }) {
  const [state, action, pending] = useActionState(settleDebt, undefined);
  const owe = debt.net < 0;
  const even = debt.net === 0;
  const amount = Math.abs(debt.net);
  const both = debt.owed > 0 && debt.owe > 0;
  return (
    <details className="py-3">
      <summary className="flex cursor-pointer list-none items-center gap-3">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${owe ? "bg-expense/15 text-expense" : "bg-income/15 text-income"}`}>
          <Icon name={owe ? "Transfer Keluar" : "Pemasukan Lain"} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px]">{even ? `Impas dengan ${debt.person}` : owe ? `Utang ke ${debt.person}` : `${debt.person} berutang`}</span>
          <span className="block truncate text-xs text-muted">
            {both ? "Sudah saling dipotong · " : ""}
            {debt.entries.length} catatan
          </span>
        </span>
        <span className={`shrink-0 text-[15px] tabular-nums ${owe ? "text-expense" : "text-income"}`}>{formatRp(amount)}</span>
      </summary>
      <div className="space-y-3 pt-3 pl-12">
        <ul className="space-y-1.5 text-sm">
          {debt.entries.map((e, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span className="min-w-0 truncate">
                <span className="text-muted tabular-nums">{day.format(e.at)}</span> {e.note}
              </span>
              <span className={`shrink-0 tabular-nums ${e.amount > 0 ? "text-income" : "text-expense"}`}>
                {e.amount > 0 ? "+" : "−"}{formatRp(Math.abs(e.amount))}
              </span>
            </li>
          ))}
        </ul>
        <WhatsAppSend person={debt.person} phone={debt.phone ?? null} text={debtMessage(debt)} />
        {both && (
          <p className="text-xs text-muted">
            {debt.person} berutang {formatRp(debt.owed)}, Anda berutang {formatRp(debt.owe)}. Saat dilunasi, keduanya dipotong dulu, jadi yang dibayar hanya selisihnya
          </p>
        )}
        <form action={action} className="space-y-2">
          <input type="hidden" name="person" value={debt.person} />
          {even ? (
            <button className="btn-sm w-full" disabled={pending}>Saling potong, impas</button>
          ) : (
            <>
              <div className="flex gap-2">
                <input
                  key={amount}
                  name="amount"
                  aria-label={owe ? "Nominal dibayar" : "Nominal diterima"}
                  inputMode="numeric"
                  className="field h-9 w-32 shrink-0 text-sm tabular-nums"
                  defaultValue={amount.toLocaleString("id-ID")}
                  required
                />
                <select name="account" aria-label={owe ? "Bayar dari" : "Masuk ke"} className="field h-9 min-w-0 flex-1 text-sm" defaultValue={cash[0]}>
                  {cash.map((a) => <option key={a}>{a}</option>)}
                </select>
              </div>
              <button className="btn-sm w-full" disabled={pending}>{owe ? "Sudah dibayar" : "Sudah diterima"}</button>
              <p className="text-xs text-muted">Kurang dari sisa jadi cicilan. Lebihnya dicatat sebagai {owe ? "pengeluaran" : "pemasukan"}</p>
            </>
          )}
        </form>
        {state?.message && <p className={`text-sm ${state.ok ? "text-income" : "text-expense"}`}>{state.message}</p>}
      </div>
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
