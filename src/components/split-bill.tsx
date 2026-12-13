"use client";

import { useState, useTransition } from "react";
import { saveSplit, type FormState, type ReceiptDraft } from "@/app/actions";
import { EXPENSE_CATEGORIES } from "@/lib/categories";
import { formatRp } from "@/lib/format";
import { ME, breakdownOf, label, shareText, splitBill, type SplitLine } from "@/lib/split";
import { billMessage } from "@/lib/whatsapp";
import { WhatsAppSend } from "./whatsapp-send";

const digits = (v: string) => Number(v.replace(/\D/g, "")) || 0;
const shortDate = (v: string) => new Date(`${v}:00+07:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" });

export function SplitBill({ draft, onDone }: { draft: ReceiptDraft; onDone: (state: FormState) => void }) {
  const [lines, setLines] = useState<SplitLine[]>(draft.lines);
  const [people, setPeople] = useState<string[]>([ME]);
  const [active, setActive] = useState(ME);
  const [newName, setNewName] = useState("");
  const [extras, setExtras] = useState({ service: draft.service, tax: draft.tax, discount: draft.discount });
  const [payer, setPayer] = useState(ME);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ state: FormState; text: string; personal: { person: string; phone: string | null; text: string }[] } | null>(null);
  const [pending, start] = useTransition();

  const { subtotal, total, shares } = splitBill(lines, extras);
  const unassigned = lines.some((l) => l.people.length === 0);
  const suggestions = draft.friends.filter((f) => !people.some((p) => p.toLowerCase() === f.toLowerCase()));

  const addPerson = (raw: string) => {
    const name = raw.replace(/[^\p{L}\p{N} .'-]/gu, "").trim().replace(/\s+/g, " ").slice(0, 16);
    // Words for the user themselves would mix up whose share is whose
    if (!name || ["saya", "aku", "me"].includes(name.toLowerCase())) return;
    const existing = people.find((p) => p.toLowerCase() === name.toLowerCase());
    if (!existing) setPeople([...people, name]);
    setActive(existing ?? name);
    setNewName("");
  };

  // Tapping a portion gives it to the chosen person, or takes it back. Several people share it evenly
  const toggle = (i: number) =>
    setLines(lines.map((l, j) => {
      if (j !== i) return l;
      return { ...l, people: l.people.includes(active) ? l.people.filter((p) => p !== active) : [...l.people, active] };
    }));

  const setPrice = (i: number, price: number) => setLines(lines.map((l, j) => (j === i ? { ...l, price } : l)));

  const submit = (form: FormData) => {
    if (unassigned) return setError("Masih ada item yang belum dipilih siapa pemesannya");
    setError("");
    start(async () => {
      let r: Awaited<ReturnType<typeof saveSplit>>;
      try {
        r = await saveSplit({
          key: draft.key,
          merchant: String(form.get("merchant") ?? ""),
          note: String(form.get("note") ?? ""),
          category: String(form.get("category") ?? ""),
          occurred_at: draft.occurred_at,
          payer,
          account: String(form.get("account") ?? ""),
          lines,
          ...extras,
        });
      } catch {
        return setError("Gagal menyimpan. Cek sinyal lalu coba lagi");
      }
      if (!r?.ok) return setError(r?.message ?? "Gagal menyimpan, coba lagi");
      // Friends see what it was, like "Ngopi", and the full place stays in the user's own record
      const title = String(form.get("note") ?? "").trim() || String(form.get("merchant") ?? "").trim();
      const date = shortDate(draft.occurred_at);
      const friendPaid = payer !== ME;
      // Each friend gets only their own order. When a friend paid, they get the user's order instead
      const personal = (r.contacts ?? []).map((c) => {
        const who = friendPaid ? ME : people.find((p) => p.toLowerCase() === c.person.toLowerCase()) ?? c.person;
        const share = shares.get(who) ?? 0;
        return { person: c.person, phone: c.phone, text: billMessage({ title, date, breakdown: breakdownOf(lines, extras, who, share), net: c.net, open: c.open, friendPaid }) };
      });
      setSaved({ state: r, text: shareText({ title, date, lines, shares, total, payer }), personal });
    });
  };

  if (saved) {
    return (
      <div className="card mt-3 space-y-3">
        <p className="text-sm text-income">{saved.state?.message}</p>
        {saved.personal.map((p) => (
          <div key={p.person} className="space-y-2 rounded-xl bg-soft p-3">
            <pre className="font-sans text-xs whitespace-pre-wrap">{p.text}</pre>
            <WhatsAppSend person={p.person} phone={p.phone} text={p.text} />
          </div>
        ))}
        <details className="text-sm">
          <summary className="cursor-pointer list-none text-accent">Kirim semua rincian ke grup</summary>
          <pre className="mt-2 rounded-xl bg-soft p-3 font-sans text-xs whitespace-pre-wrap">{saved.text}</pre>
          <a href={`https://wa.me/?text=${encodeURIComponent(saved.text)}`} target="_blank" rel="noopener noreferrer" className="btn-sm mt-2 flex w-full items-center justify-center">
            Pilih grup di WhatsApp
          </a>
        </details>
        <button type="button" className="w-full py-2 text-sm text-muted" onClick={() => onDone(saved.state)}>Selesai</button>
      </div>
    );
  }

  return (
    <form action={submit} className="card mt-3 space-y-4">
      <div>
        <p className="text-sm font-medium">Siapa saja yang ikut?</p>
        <p className="text-xs text-muted">Pilih nama, lalu ketuk item yang dia pesan</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {people.map((p) => (
            <button key={p} type="button" className="chip" data-on={active === p} onClick={() => setActive(p)}>
              {label(p)}
            </button>
          ))}
          {suggestions.map((f) => (
            <button key={f} type="button" className="chip text-muted" onClick={() => addPerson(f)}>
              + {f}
            </button>
          ))}
        </div>
        <div className="mt-2 flex gap-2">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addPerson(newName);
              }
            }}
            aria-label="Nama teman"
            className="field h-9 flex-1 text-sm"
            placeholder="Nama teman lain"
            maxLength={16}
          />
          <button type="button" className="btn-sm shrink-0" onClick={() => addPerson(newName)}>Tambah</button>
        </div>
      </div>

      <ul className="divide-y divide-line border-y border-line">
        {lines.map((l, i) => (
          <li key={i} className="flex items-center gap-3 py-2">
            <button type="button" onClick={() => toggle(i)} className="min-w-0 flex-1 text-left">
              <span className="block truncate text-sm">{l.name}</span>
              <span className={`block truncate text-xs ${l.people.length ? "text-accent" : "text-expense"}`}>
                {l.people.length ? l.people.map(label).join(" + ") : "Belum dipilih"}
              </span>
            </button>
            <input
              aria-label={`Harga ${l.name}`}
              inputMode="numeric"
              className="field h-9 w-28 shrink-0 text-right text-sm tabular-nums"
              value={l.price.toLocaleString("id-ID")}
              onChange={(e) => setPrice(i, digits(e.target.value))}
            />
          </li>
        ))}
      </ul>
      {draft.free > 0 && <p className="-mt-2 text-xs text-muted">{draft.free} item gratis tidak dibagi</p>}

      <div className="grid grid-cols-3 gap-2">
        {(["service", "tax", "discount"] as const).map((k) => (
          <label key={k} className="block">
            <span className="label">{k === "service" ? "Service" : k === "tax" ? "Pajak" : "Diskon"}</span>
            <input
              inputMode="numeric"
              className="field h-9 text-sm tabular-nums"
              value={extras[k].toLocaleString("id-ID")}
              onChange={(e) => setExtras({ ...extras, [k]: digits(e.target.value) })}
            />
          </label>
        ))}
      </div>
      <div className="flex justify-between text-sm">
        <span className="text-muted">Subtotal {formatRp(subtotal)}</span>
        <span className="font-medium tabular-nums">Total {formatRp(total)}</span>
      </div>
      {draft.total > 0 && draft.total !== total && (
        <p className="text-xs text-expense">Total di struk {formatRp(draft.total)}. Cek lagi harga, pajak atau diskon</p>
      )}

      <div className="space-y-1 rounded-xl bg-soft p-3">
        {[...shares].map(([p, v]) => (
          <div key={p} className="flex justify-between text-sm">
            <span>{label(p)}</span>
            <span className="tabular-nums">{formatRp(v)}</span>
          </div>
        ))}
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">Yang membayar ke kasir</p>
        <div className="flex flex-wrap gap-2">
          {people.map((p) => (
            <button key={p} type="button" className="chip" data-on={payer === p} onClick={() => setPayer(p)}>
              {label(p)}
            </button>
          ))}
        </div>
        {payer === ME ? (
          <select name="account" aria-label="Dibayar pakai" className="field" defaultValue={draft.accounts[0]}>
            {draft.accounts.map((a) => <option key={a}>{a}</option>)}
          </select>
        ) : (
          <p className="text-xs text-muted">
            Bagian Anda {formatRp(shares.get(ME) ?? 0)} dicatat sebagai pengeluaran dan utang ke {payer}. Bagian teman lain tidak dicatat
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <input name="merchant" aria-label="Tempat" className="field" placeholder="Tempat" defaultValue={draft.merchant ?? ""} maxLength={80} />
        <select name="category" aria-label="Kategori" className="field" defaultValue="Makan & Minum">
          {EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <input name="note" aria-label="Untuk apa" className="field" placeholder="Untuk apa, misal Ngopi atau Makan" defaultValue={draft.activity ?? ""} maxLength={80} />

      {error && <p className="text-sm text-expense">{error}</p>}
      <div className="flex gap-2">
        <button type="button" className="h-11 rounded-xl px-4 text-sm text-muted active:bg-soft" onClick={() => onDone(undefined)}>
          Batal
        </button>
        <button className="btn flex-1" disabled={pending}>{pending ? "Menyimpan…" : "Simpan pembagian"}</button>
      </div>
    </form>
  );
}
