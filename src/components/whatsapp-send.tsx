"use client";

import { useState, useTransition } from "react";
import { saveFriendPhone } from "@/app/actions";
import { waLink } from "@/lib/whatsapp";

const pretty = (phone: string) => "0" + phone.slice(2).replace(/(\d{3})(\d{4})(\d+)/, "$1 $2 $3");

// Opens the friend's own chat with the message filled in. The number is asked once and kept
export function WhatsAppSend({ person, phone: saved, text }: { person: string; phone: string | null; text: string }) {
  const [phone, setPhone] = useState(saved);
  const [editing, setEditing] = useState(!saved);
  const [input, setInput] = useState(saved ? pretty(saved) : "");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const save = () =>
    start(async () => {
      let r: Awaited<ReturnType<typeof saveFriendPhone>>;
      try {
        r = await saveFriendPhone(person, input);
      } catch {
        return setError("Gagal menyimpan. Cek sinyal lalu coba lagi");
      }
      if (!r.ok || !r.phone) return setError(r.message ?? "Gagal menyimpan");
      setError("");
      setPhone(r.phone);
      setEditing(false);
    });

  if (editing || !phone) {
    return (
      <div className="space-y-1">
        <div className="flex gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                save();
              }
            }}
            type="tel"
            inputMode="tel"
            aria-label={`Nomor WhatsApp ${person}`}
            className="field h-9 min-w-0 flex-1 text-sm"
            placeholder={`No. WhatsApp ${person}`}
          />
          <button type="button" className="btn-sm shrink-0" disabled={pending} onClick={save}>
            {pending ? "Menyimpan…" : "Simpan"}
          </button>
        </div>
        {error && <p className="text-xs text-expense">{error}</p>}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <a href={waLink(phone, text)} target="_blank" rel="noopener noreferrer" className="btn-sm flex flex-1 items-center justify-center">
        Kirim ke {person}
      </a>
      <button type="button" className="shrink-0 px-1 text-xs text-muted" onClick={() => setEditing(true)}>
        {pretty(phone)}
      </button>
    </div>
  );
}
