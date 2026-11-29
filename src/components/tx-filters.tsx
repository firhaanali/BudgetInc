"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, TRANSFER } from "@/lib/categories";
import { Icon } from "./icons";

const TYPES = [
  { value: "", label: "Semua jenis" },
  { value: "expense", label: "Keluar" },
  { value: "income", label: "Masuk" },
  { value: "transfer", label: "Pindah" },
];

/** Search box and filter chips for the history list; everything lives in the URL so results can be shared or reloaded. */
export function TxFilters({ accounts }: { accounts: string[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const urlQ = params.get("q") ?? "";
  const [q, setQ] = useState(urlQ);
  const [seenUrlQ, setSeenUrlQ] = useState(urlQ);
  // When the URL changes from outside (Reset, back button), bring the input in line with it.
  if (urlQ !== seenUrlQ) {
    setSeenUrlQ(urlQ);
    if (urlQ !== q.trim()) setQ(urlQ);
  }
  const [pending, start] = useTransition();
  const first = useRef(true);

  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    start(() => router.replace(`/transactions${next.size ? `?${next}` : ""}`, { scroll: false }));
  };

  // Debounce typing so the list updates without a request per keystroke.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => update({ q: q.trim() }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const select = (name: string, label: string, options: { value: string; label: string }[], fallback = "") => {
    const value = params.get(name) ?? fallback;
    return (
      <label className="relative shrink-0">
        <span className="sr-only">{label}</span>
        <select
          value={value}
          onChange={(e) => update({ [name]: e.target.value })}
          className={`h-8 appearance-none rounded-full border pr-7 pl-3 text-sm outline-none ${
            value && value !== "0" ? "border-accent bg-accent text-accent-ink" : "border-line bg-surface text-muted"
          }`}
        >
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <Icon name="chevron" className={`pointer-events-none absolute top-2 right-2 h-4 w-4 rotate-90 ${value && value !== "0" ? "text-accent-ink" : "text-muted"}`} />
      </label>
    );
  };

  const categories = [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES, TRANSFER];

  return (
    <div className="space-y-2">
      <div className="relative">
        <span className="pointer-events-none absolute top-3 left-3.5 text-muted">
          <Icon name="search" />
        </span>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Cari tempat, catatan, kategori"
          aria-label="Cari transaksi"
          className="field pl-10"
          enterKeyHint="search"
        />
        {pending && <span className="absolute top-3.5 right-3.5 h-4 w-4 animate-spin rounded-full border-2 border-muted border-t-transparent" />}
      </div>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {/* A text search covers every period unless narrowed back to this one. */}
        {select(
          "all",
          "Rentang",
          [
            { value: "0", label: "Periode ini" },
            { value: "1", label: "Semua periode" },
          ],
          urlQ ? "1" : "0",
        )}
        {select("type", "Jenis", TYPES)}
        {select("cat", "Kategori", [{ value: "", label: "Semua kategori" }, ...categories.map((c) => ({ value: c, label: c }))])}
        {select("acc", "Rekening", [{ value: "", label: "Semua rekening" }, ...accounts.map((a) => ({ value: a, label: a }))])}
      </div>
    </div>
  );
}
