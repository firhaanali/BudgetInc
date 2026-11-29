"use client";

import { useState } from "react";
import { Icon } from "./icons";

const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const WEEK = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const parse = (v: string) => v.split("-").map(Number) as [number, number, number];

function shift(date: string, days: number) {
  const [y, m, d] = parse(date);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return iso(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
}

function label(date: string) {
  const [, m, d] = parse(date);
  return `${d} ${SHORT[m - 1]}`;
}

/**
 * Date and time input for transactions. `value` and `today` are WIB "YYYY-MM-DDTHH:MM" / "YYYY-MM-DD" strings.
 * Paydays are marked so it is easy to see which budget period a date falls in.
 */
export function DateTimePicker({ name, value, today, paydays }: { name: string; value: string; today: string; paydays: string[] }) {
  const [date, setDate] = useState(value.slice(0, 10));
  const [time, setTime] = useState(value.slice(11, 16));
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => {
    const [y, m] = parse(value.slice(0, 10));
    return { y, m: m - 1 };
  });
  const yesterday = shift(today, -1);
  const custom = date !== today && date !== yesterday;
  const paySet = new Set(paydays);

  const first = new Date(Date.UTC(view.y, view.m, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
  const move = (n: number) => setView(({ y, m }) => ({ y: y + Math.floor((m + n) / 12), m: (((m + n) % 12) + 12) % 12 }));

  return (
    <div>
      <input type="hidden" name={name} value={`${date}T${time}`} />
      <div className="flex items-center gap-2">
        <button type="button" className="chip" data-on={date === today} onClick={() => { setDate(today); setOpen(false); }}>Hari ini</button>
        <button type="button" className="chip" data-on={date === yesterday} onClick={() => { setDate(yesterday); setOpen(false); }}>Kemarin</button>
        <button type="button" className="chip" data-on={custom || open} onClick={() => setOpen((o) => !o)}>
          <Icon name="calendar" className="h-4 w-4" />
          {custom ? label(date) : "Pilih"}
        </button>
        <input
          type="time"
          aria-label="Jam"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          className="ml-auto h-8 rounded-full border border-line bg-surface px-3 text-sm tabular-nums outline-none focus:border-accent"
        />
      </div>

      {open && (
        <div className="mt-3 rounded-2xl border border-line bg-surface p-3">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label="Bulan sebelumnya" onClick={() => move(-1)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted active:bg-soft">
              <Icon name="back" className="h-4 w-4" />
            </button>
            <p className="text-sm font-medium">{MONTHS[view.m]} {view.y}</p>
            <button type="button" aria-label="Bulan berikutnya" onClick={() => move(1)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted active:bg-soft">
              <Icon name="chevron" className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-7 text-center text-[11px] text-muted">
            {WEEK.map((w) => <span key={w} className="py-1">{w}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-y-1 text-center text-sm">
            {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} />)}
            {Array.from({ length: days }, (_, i) => {
              const d = iso(view.y, view.m, i + 1);
              const future = d > today;
              const selected = d === date;
              return (
                <button
                  key={d}
                  type="button"
                  disabled={future}
                  onClick={() => { setDate(d); setOpen(false); }}
                  className={`relative mx-auto flex h-9 w-9 items-center justify-center rounded-full tabular-nums transition-colors disabled:text-line ${
                    selected ? "bg-accent text-accent-ink" : d === today ? "ring-1 ring-accent" : "active:bg-soft"
                  }`}
                >
                  {i + 1}
                  {paySet.has(d) && <span className={`absolute bottom-1 h-1 w-1 rounded-full ${selected ? "bg-accent-ink" : "bg-accent"}`} />}
                </button>
              );
            })}
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted">
            <span className="h-1 w-1 rounded-full bg-accent" /> gajian
          </p>
        </div>
      )}
    </div>
  );
}

/** Month picker for installment/subscription ranges. Value is "YYYY-MM" or "" when optional and empty. */
export function MonthPicker({ name, value, optional, placeholder = "Pilih bulan" }: { name: string; value: string; optional?: boolean; placeholder?: string }) {
  const [current, setCurrent] = useState(value);
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(() => Number((value || new Date().toISOString()).slice(0, 4)));
  const [cy, cm] = current ? current.split("-").map(Number) : [0, 0];

  return (
    <div>
      <input type="hidden" name={name} value={current} />
      <button type="button" onClick={() => setOpen((o) => !o)} className="field flex items-center justify-between text-left">
        <span className={current ? "" : "text-muted"}>{current ? `${SHORT[cm - 1]} ${cy}` : placeholder}</span>
        <Icon name="calendar" className="h-4 w-4 text-muted" />
      </button>
      {open && (
        <div className="mt-2 rounded-2xl border border-line bg-surface p-3">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label="Tahun sebelumnya" onClick={() => setYear(year - 1)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted active:bg-soft">
              <Icon name="back" className="h-4 w-4" />
            </button>
            <p className="text-sm font-medium tabular-nums">{year}</p>
            <button type="button" aria-label="Tahun berikutnya" onClick={() => setYear(year + 1)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted active:bg-soft">
              <Icon name="chevron" className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1.5 text-sm">
            {SHORT.map((m, i) => {
              const v = `${year}-${pad(i + 1)}`;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => { setCurrent(v); setOpen(false); }}
                  className={`h-9 rounded-lg transition-colors ${v === current ? "bg-accent text-accent-ink" : "bg-soft active:opacity-70"}`}
                >
                  {m}
                </button>
              );
            })}
          </div>
          {optional && current && (
            <button type="button" onClick={() => { setCurrent(""); setOpen(false); }} className="mt-2 w-full py-1.5 text-sm text-muted">
              Tanpa batas
            </button>
          )}
        </div>
      )}
    </div>
  );
}
