"use client";

import { useActionState, useState } from "react";
import { deleteRecurring, saveSettings } from "@/app/actions";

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

export function DeleteRecurringButton({ id, name }: { id: number; name: string }) {
  return (
    <form action={deleteRecurring} onSubmit={(e) => { if (!confirm(`Hapus ${name}? Riwayat yang sudah tercatat tetap ada.`)) e.preventDefault(); }}>
      <input type="hidden" name="id" value={id} />
      <button aria-label={`Hapus ${name}`} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors active:bg-soft">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 7h14M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
        </svg>
      </button>
    </form>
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
