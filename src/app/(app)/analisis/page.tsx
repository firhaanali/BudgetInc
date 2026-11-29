import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { getInsights } from "@/lib/insights";
import { formatDate, formatPeriod, formatRp } from "@/lib/format";
import { Money, PageLoading, Section, TxRow } from "@/components/ui";

export default function AnalisisPage({ searchParams }: PageProps<"/analisis">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

const pct = (a: number, b: number) => Math.round(((a - b) / b) * 100);

async function Content({ searchParams }: { searchParams: PageProps<"/analisis">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const raw = Math.trunc(Number(sp.p));
  const offset = Number.isFinite(raw) ? Math.max(-120, Math.min(0, raw)) : 0;
  const d = await getInsights(offset);

  const href = (o: number, cat?: string) => {
    const q = new URLSearchParams();
    if (o) q.set("p", String(o));
    if (cat) q.set("cat", cat);
    const s = q.toString();
    return s ? `/analisis?${s}` : "/analisis";
  };

  const pick = (name: unknown) => d.categories.find((c) => c.name === name)?.name;
  const selected = pick(sp.cat) ?? pick("Makan & Minum") ?? d.categories[0]?.name;
  const series = d.trend.map((p) => ({ start: p.start, amount: p.categories.find((c) => c.name === selected)?.amount ?? 0 }));
  const max = Math.max(1, ...series.map((s) => s.amount));
  const maxCat = d.categories[0]?.amount ?? 1;

  const notes: string[] = [];
  const top = d.categories[0];
  if (top) notes.push(`Paling banyak untuk ${top.name}, ${Math.round(top.share * 100)}% dari pengeluaran`);
  if (d.variableTop && d.variableTop.name !== top?.name) {
    notes.push(`Di luar cicilan dan tagihan, paling banyak untuk ${d.variableTop.name} (${formatRp(d.variableTop.amount)})`);
  }
  if (d.food.count > 0) {
    let line = `Makan rata-rata ${formatRp(d.food.perDay)} per hari, ${formatRp(d.food.perMeal)} sekali beli`;
    if (d.food.pastPerDay) {
      const diff = pct(d.food.perDay, d.food.pastPerDay);
      if (Math.abs(diff) >= 5) line += `, ${diff > 0 ? "naik" : "turun"} ${Math.abs(diff)}% dari periode sebelumnya`;
    }
    notes.push(line);
    if (d.food.projected) notes.push(`Kalau begini terus, makan habis sekitar ${formatRp(d.food.projected)} periode ini`);
  }
  if (d.peakDay) notes.push(`Paling boros di hari ${d.peakDay.name}`);
  if (d.pastAverage && !d.running) {
    const diff = pct(d.total, d.pastAverage);
    if (Math.abs(diff) >= 5) notes.push(`Total pengeluaran ${diff > 0 ? "lebih besar" : "lebih kecil"} ${Math.abs(diff)}% dari rata-rata`);
  }

  return (
    <div className="space-y-8">
      <header className="flex items-center gap-1">
        <NavArrow href={href(offset - 1)} label="Periode sebelumnya" d="M15 6l-6 6 6 6" />
        <h1 className="text-xl font-semibold tracking-tight tabular-nums">{formatPeriod(d.period)}</h1>
        <NavArrow href={offset < 0 ? href(offset + 1) : undefined} label="Periode berikutnya" d="M9 6l6 6-6 6" />
      </header>

      <div>
        <p className="text-sm text-muted">Pengeluaran{d.running ? ` ${Math.ceil(d.days)} hari pertama` : ""}</p>
        <Money value={d.total} className="mt-1 block text-[32px] leading-tight font-semibold tracking-tight" />
        {d.pastAverage !== null && (
          <p className="text-xs text-muted">rata-rata <Money value={d.pastAverage} /> per periode</p>
        )}
        {d.invested > 0 && <p className="text-xs text-muted">Investasi <Money value={d.invested} />, tidak dihitung pengeluaran</p>}
      </div>

      {notes.length > 0 && (
        <Section title="Ringkasan">
          <ul className="card space-y-3 text-sm">
            {notes.map((n) => (
              <li key={n} className="flex gap-3">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                <span>{n}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {d.food.count > 0 && (
        <Section title="Makan & Minum">
          <dl className="card grid grid-cols-2 gap-x-4 gap-y-4 text-sm">
            <Stat label="Total" value={<Money value={d.food.total} />} />
            <Stat label="Per hari" value={<Money value={d.food.perDay} />} />
            <Stat label="Sekali beli" value={<Money value={d.food.perMeal} />} />
            <Stat label="Jumlah" value={`${d.food.count} kali`} />
          </dl>
        </Section>
      )}

      {selected && (
        <Section title="Per kategori">
          <div className="card">
            <p className="text-sm">{selected}</p>
            <div className="mt-4 flex h-28 items-end gap-2">
              {series.map((s, i) => (
                <div key={i} className="flex h-full flex-1 flex-col justify-end gap-2">
                  <div className={`rounded ${i === series.length - 1 ? "bg-accent" : "bg-soft"}`} style={{ height: `${Math.max(3, (s.amount / max) * 100)}%` }} />
                  <span className="text-center font-mono text-[10px] text-muted">{formatDate(s.start).split(" ")[1]}</span>
                </div>
              ))}
            </div>
            <ul className="mt-5 border-t border-line pt-1">
              {d.categories.map((c) => (
                <li key={c.name}>
                  <Link href={href(offset, c.name)} scroll={false} className="block py-2 text-sm">
                    <div className="flex justify-between gap-3">
                      <span className={c.name === selected ? "font-medium" : ""}>{c.name}</span>
                      <span className="text-muted tabular-nums">{Math.round(c.share * 100)}% · {formatRp(c.amount)}</span>
                    </div>
                    <div className="mt-1.5 h-1 rounded-full bg-soft">
                      <div className={`h-1 rounded-full ${c.name === selected ? "bg-accent" : "bg-ink/30"}`} style={{ width: `${(c.amount / maxCat) * 100}%` }} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </Section>
      )}

      {d.topMerchants.length > 0 && (
        <Section title="Per tempat">
          <div className="card divide-y divide-line py-0">
            {d.topMerchants.map((m) => (
              <div key={m.name} className="flex h-12 items-center justify-between gap-3 text-sm">
                <span className="truncate">{m.name}</span>
                <Money value={m.amount} className="shrink-0" />
              </div>
            ))}
          </div>
        </Section>
      )}

      {d.biggest.length > 0 && (
        <Section title="Pengeluaran terbesar">
          <div className="card divide-y divide-line py-0">{d.biggest.map((t) => <TxRow key={t.id} tx={t} showDay />)}</div>
        </Section>
      )}

      {d.total === 0 && <p className="py-8 text-center text-sm text-muted">Belum ada pengeluaran di periode ini</p>}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="mt-0.5 text-base">{value}</dd>
    </div>
  );
}

function NavArrow({ href, label, d }: { href?: string; label: string; d: string }) {
  const icon = (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
  if (!href) return <span className="flex h-9 w-9 items-center justify-center text-line">{icon}</span>;
  return (
    <Link href={href} aria-label={label} className="flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors active:bg-soft">
      {icon}
    </Link>
  );
}
