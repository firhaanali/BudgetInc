"use client";

import { useActionState, useState } from "react";
import { addAccount, deleteAccount, deleteRecurring, saveSettings, setAccountBalance, updateRecurring } from "@/app/actions";
import { EXPENSE_CATEGORIES } from "@/lib/categories";

export function CopyField({ label, value, secret }: { label: string; value: string; secret?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex h-14 items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm">{label}</p>
        <p className="truncate font-mono text-xs text-muted">{secret ? value.slice(0, 12) + "••••••" : value}</p>
      </div>
      <button
        type="button"
        className="shrink-0 text-sm text-accent"
        onClick={async () => {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? "Tersalin" : "Salin"}
      </button>
    </div>
  );
}

type RecurringValues = {
  id: number;
  name: string;
  kind: string;
  amount: number;
  category: string;
  day_of_month: number;
  end_month: string | null;
  account: string;
};

export function RecurringEditor({ r, accounts }: { r: RecurringValues; accounts: string[] }) {
  const [state, action, pending] = useActionState(updateRecurring, undefined);
  const options = accounts.includes(r.account) ? accounts : [...accounts, r.account];
  return (
    <div className="space-y-3 pt-3">
      <form action={action} className="space-y-3">
        <input type="hidden" name="id" value={r.id} />
        <input name="name" aria-label="Nama" className="field" defaultValue={r.name} required />
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor={`amt-${r.id}`}>Nominal</label>
            <input id={`amt-${r.id}`} name="amount" inputMode="numeric" className="field tabular-nums" defaultValue={r.amount.toLocaleString("id-ID")} required />
          </div>
          <div>
            <label className="label" htmlFor={`day-${r.id}`}>Tanggal</label>
            <input id={`day-${r.id}`} name="day_of_month" type="number" min={1} max={31} className="field" defaultValue={r.day_of_month} required />
          </div>
          <div>
            <label className="label" htmlFor={`cat-${r.id}`}>Kategori</label>
            <select id={`cat-${r.id}`} name="category" className="field" defaultValue={r.category}>
              {EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor={`acc-${r.id}`}>Dipotong dari</label>
            <select id={`acc-${r.id}`} name="account" className="field" defaultValue={r.account}>
              {options.map((a) => <option key={a}>{a}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label className="label" htmlFor={`end-${r.id}`}>{r.kind === "installment" ? "Cicilan terakhir" : "Berakhir"}</label>
          <input id={`end-${r.id}`} name="end_month" type="month" className="field" defaultValue={r.end_month?.slice(0, 7) ?? ""} required={r.kind === "installment"} />
        </div>
        {state?.message && <p className={`text-sm ${state.ok ? "text-income" : "text-expense"}`}>{state.message}</p>}
        <button className="btn w-full" disabled={pending}>{pending ? "Menyimpan…" : "Simpan"}</button>
      </form>
      <form action={deleteRecurring} onSubmit={(e) => { if (!confirm(`Hapus ${r.name}? Riwayat yang sudah tercatat tetap ada.`)) e.preventDefault(); }}>
        <input type="hidden" name="id" value={r.id} />
        <button className="w-full py-2 text-sm text-expense">Hapus</button>
      </form>
    </div>
  );
}

export function SalaryForm({ salary }: { salary: number }) {
  const [state, action, pending] = useActionState(saveSettings, undefined);
  return (
    <form action={action} className="flex gap-2">
      <input name="salary_amount" aria-label="Gaji bersih per bulan" inputMode="numeric" className="field tabular-nums" placeholder="Gaji bersih" defaultValue={salary ? salary.toLocaleString("id-ID") : ""} />
      <button className="btn shrink-0 px-5" disabled={pending}>{state?.ok && !pending ? "Tersimpan" : "Simpan"}</button>
    </form>
  );
}

type AccountValues = { name: string; balance: number | null; kind: "cash" | "credit"; due_day: number | null };

export function AccountsEditor({ accounts }: { accounts: AccountValues[] }) {
  const [state, action, pending] = useActionState(addAccount, undefined);
  return (
    <div className="card py-0">
      <div className="divide-y divide-line">
        {accounts.map((a) => <AccountRow key={a.name} {...a} />)}
      </div>
      <form action={action} className="flex gap-2 border-t border-line py-4">
        <input name="name" aria-label="Rekening baru" className="field" placeholder="Rekening baru, misal GoPay" maxLength={24} autoComplete="off" />
        <button className="btn shrink-0 px-5" disabled={pending}>Tambah</button>
      </form>
      {state?.message && !state.ok && <p className="pb-4 text-sm text-expense">{state.message}</p>}
    </div>
  );
}

function AccountRow({ name, balance, kind, due_day }: AccountValues) {
  const [state, action, pending] = useActionState(setAccountBalance, undefined);
  const [credit, setCredit] = useState(kind === "credit");
  const fmt = (n: number) => (n < 0 ? "−" : "") + "Rp " + Math.abs(n).toLocaleString("id-ID");
  const owed = balance !== null ? Math.max(0, -balance) : null;
  return (
    <details>
      <summary className="flex h-14 cursor-pointer list-none items-center justify-between gap-3">
        <span>{name}</span>
        {balance === null ? (
          <span className="text-sm text-accent">Atur saldo</span>
        ) : kind === "credit" ? (
          <span className="text-sm text-muted tabular-nums">tagihan <span className="text-ink">{fmt(owed!)}</span></span>
        ) : (
          <span className="tabular-nums">{fmt(balance)}</span>
        )}
      </summary>
      <div className="space-y-3 pb-4">
        <form action={action} className="space-y-3">
          <input type="hidden" name="name" value={name} />
          <input type="hidden" name="kind" value={credit ? "credit" : "cash"} />
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-soft p-1 text-sm">
            {[false, true].map((c) => (
              <button
                key={String(c)}
                type="button"
                onClick={() => setCredit(c)}
                className={`rounded-lg py-2 ${credit === c ? "bg-surface font-medium shadow-sm" : "text-muted"}`}
              >
                {c ? "Kredit / PayLater" : "Uang"}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              name="balance"
              aria-label={credit ? `Tagihan ${name} sekarang` : `Saldo ${name} sekarang`}
              inputMode="numeric"
              className="field tabular-nums"
              placeholder={credit ? "Tagihan sekarang" : "Saldo sekarang"}
              defaultValue={balance === null ? "" : credit ? (owed ?? 0).toLocaleString("id-ID") : balance.toLocaleString("id-ID")}
              key={String(credit)}
            />
            {credit && (
              <input name="due_day" type="number" min={1} max={31} aria-label="Tanggal jatuh tempo" className="field w-24 shrink-0" placeholder="Tgl" defaultValue={due_day ?? ""} />
            )}
          </div>
          {credit && <p className="text-xs text-muted">Pemakaian bulan ini dibayar di tanggal jatuh tempo bulan depan</p>}
          <button className="btn w-full" disabled={pending}>{state?.ok && !pending ? "Tersimpan" : "Simpan"}</button>
        </form>
        {state?.message && !state.ok && <p className="text-sm text-expense">{state.message}</p>}
        <form action={deleteAccount} onSubmit={(e) => { if (!confirm(`Hapus rekening ${name}? Transaksi lama tetap ada.`)) e.preventDefault(); }}>
          <input type="hidden" name="name" value={name} />
          <button className="text-sm text-muted">Hapus rekening</button>
        </form>
      </div>
    </details>
  );
}
