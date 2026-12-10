"use client";

import { useActionState, useState } from "react";
import { addAccount, deleteAccount, deleteRecurring, saveSettings, setAccountBalance, updateRecurring } from "@/app/actions";
import { EXPENSE_CATEGORIES } from "@/lib/categories";
import { MonthPicker } from "./date-picker";
import { AutopayField } from "./recurring-form";
import { Money } from "./ui";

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
  autopay: boolean;
};

export function RecurringEditor({ r, accounts }: { r: RecurringValues; accounts: string[] }) {
  const [state, action, pending] = useActionState(updateRecurring, undefined);
  const options = accounts.includes(r.account) ? accounts : [...accounts, r.account];
  return (
    <div className="space-y-2 pt-3">
      <form action={action} className="space-y-2">
        <input type="hidden" name="id" value={r.id} />
        <input name="name" aria-label="Nama" className="field" defaultValue={r.name} required />
        <div className="grid grid-cols-[1fr_88px] gap-2">
          <input name="amount" aria-label="Nominal" inputMode="numeric" className="field tabular-nums" defaultValue={r.amount.toLocaleString("id-ID")} required />
          <input name="day_of_month" aria-label="Tanggal potong" type="number" min={1} max={31} className="field" defaultValue={r.day_of_month} required />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <select name="category" aria-label="Kategori" className="field" defaultValue={r.category}>
            {EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select name="account" aria-label="Dipotong dari" className="field" defaultValue={r.account}>
            {options.map((a) => <option key={a}>{a}</option>)}
          </select>
        </div>
        <div>
          <span className="label">{r.kind === "installment" ? "Cicilan terakhir" : "Berakhir"}</span>
          <MonthPicker name="end_month" value={r.end_month?.slice(0, 7) ?? ""} optional={r.kind !== "installment"} placeholder="Tanpa batas" />
        </div>
        <AutopayField defaultChecked={r.autopay} />
        {state?.message && <p className={`text-sm ${state.ok ? "text-income" : "text-expense"}`}>{state.message}</p>}
        <div className="flex gap-2 pt-1">
          <button className="btn-sm flex-1" disabled={pending}>{pending ? "Menyimpan…" : "Simpan"}</button>
          <button
            formAction={deleteRecurring}
            formNoValidate
            onClick={(e) => { if (!confirm(`Hapus ${r.name}? Riwayat yang sudah tercatat tetap ada.`)) e.preventDefault(); }}
            className="h-9 rounded-lg px-3 text-sm text-expense active:bg-soft"
          >
            Hapus
          </button>
        </div>
      </form>
    </div>
  );
}

type SalaryValues = { salary: number; day: number; shift: string; account: string; accounts: string[] };

export function SalaryForm({ salary, day, shift, account, accounts }: SalaryValues) {
  const [state, action, pending] = useActionState(saveSettings, undefined);
  const options = accounts.includes(account) ? accounts : [account, ...accounts];
  return (
    <form action={action} className="card space-y-3">
      <label className="block">
        <span className="label">Gaji bersih per bulan</span>
        <input name="salary_amount" inputMode="numeric" className="field tabular-nums" placeholder="Gaji bersih" defaultValue={salary ? salary.toLocaleString("id-ID") : ""} />
      </label>
      <div className="grid grid-cols-[88px_1fr] gap-2">
        <label className="block">
          <span className="label">Tanggal gajian</span>
          <input name="payday_day" type="number" min={1} max={31} className="field tabular-nums" defaultValue={day} required />
        </label>
        <label className="block">
          <span className="label">Kalau jatuh di hari libur</span>
          <select name="payday_shift" className="field" defaultValue={shift}>
            <option value="before">Lebih awal</option>
            <option value="after">Lebih lambat</option>
            <option value="none">Tetap tanggal itu</option>
          </select>
        </label>
      </div>
      <label className="block">
        <span className="label">Masuk ke rekening</span>
        <select name="salary_account" className="field" defaultValue={account}>
          {options.map((a) => <option key={a}>{a}</option>)}
        </select>
      </label>
      <p className="text-xs text-muted">Periode anggaran dihitung dari gajian ke gajian. Kalau gajian jatuh di akhir pekan atau libur, pilih apakah gaji cair di hari kerja sebelumnya (lebih awal) atau sesudahnya. Isi 31 untuk akhir bulan</p>
      {state?.message && !state.ok && <p className="text-sm text-expense">{state.message}</p>}
      <button className="btn w-full" disabled={pending}>{state?.ok && !pending ? "Tersimpan" : "Simpan"}</button>
    </form>
  );
}

type AccountValues = { name: string; balance: number | null; kind: "cash" | "credit"; due_day: number | null; close_day: number | null };

export function AccountsEditor({ accounts }: { accounts: AccountValues[] }) {
  const [state, action, pending] = useActionState(addAccount, undefined);
  return (
    <div className="card py-0">
      <div className="divide-y divide-line">
        {accounts.map((a) => <AccountRow key={a.name} {...a} />)}
      </div>
      <form action={action} className="flex gap-2 border-t border-line py-4">
        <input name="name" aria-label="Rekening baru" className="field" placeholder="Rekening baru, misal GoPay" maxLength={24} autoComplete="off" />
        <button className="btn shrink-0 px-4" disabled={pending}>Tambah</button>
      </form>
      {state?.message && !state.ok && <p className="pb-4 text-sm text-expense">{state.message}</p>}
    </div>
  );
}

function AccountRow({ name, balance, kind, due_day, close_day }: AccountValues) {
  const [state, action, pending] = useActionState(setAccountBalance, undefined);
  const [credit, setCredit] = useState(kind === "credit");
  const owed = balance !== null ? Math.max(0, -balance) : null;
  return (
    <details>
      <summary className="flex h-14 cursor-pointer list-none items-center justify-between gap-3">
        <span>{name}</span>
        {balance === null ? (
          <span className="text-sm text-accent">Atur saldo</span>
        ) : kind === "credit" ? (
          <span className="text-sm text-muted tabular-nums">tagihan <Money value={owed!} className="text-ink" /></span>
        ) : (
          <Money value={balance} />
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
                className={`rounded-lg py-2 ${credit === c ? "bg-seg font-medium shadow-sm" : "text-muted"}`}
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
          </div>
          {credit && (
            <div className="grid grid-cols-2 gap-2">
              <label className="relative">
                <span className="label">Jatuh tempo tgl</span>
                <input name="due_day" type="number" min={1} max={31} className="field tabular-nums" placeholder="31" defaultValue={due_day ?? ""} />
              </label>
              <label className="relative">
                <span className="label">Tutup tagihan tgl</span>
                <input name="close_day" type="number" min={1} max={31} className="field tabular-nums" placeholder="Akhir bulan" defaultValue={close_day ?? ""} />
              </label>
            </div>
          )}
          {credit && (
            <p className="text-xs text-muted">
              Pemakaian sampai tanggal tutup masuk tagihan berikutnya. Contoh: tutup 20, jatuh tempo 31. Kosongkan tutup kalau dihitung per bulan kalender
            </p>
          )}
          <button className="btn-sm w-full" disabled={pending}>{state?.ok && !pending ? "Tersimpan" : "Simpan"}</button>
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
