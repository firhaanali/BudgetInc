import Link from "next/link";
import { Suspense } from "react";
import { requirePageSession } from "@/lib/session";
import { getInsights } from "@/lib/insights";
import { formatDate, formatRp } from "@/lib/format";
import { Money, PageLoading, Section, TxRow } from "@/components/ui";
import { PeriodHeader } from "@/components/period-header";
import { getBudgetLimits } from "@/lib/budgets";
import { getRunway } from "@/lib/runway-data";
import { Icon } from "@/components/icons";

export default function AnalisisPage({ searchParams }: PageProps<"/analisis">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

const PLACES_SHOWN = 8;
const pct = (a: number, b: number) => Math.round(((a - b) / b) * 100);

async function Content({ searchParams }: { searchParams: PageProps<"/analisis">["searchParams"] }) {
  await requirePageSession();
  const sp = await searchParams;
  const raw = Math.trunc(Number(sp.p));
  const offset = Number.isFinite(raw) ? Math.max(-120, Math.min(0, raw)) : 0;
  const [d, limits, runway] = await Promise.all([getInsights(offset), getBudgetLimits(), offset === 0 ? getRunway() : null]);
  const budgetResults = [...limits.entries()].map(([category, limit]) => ({
    category,
    limit,
    spent: d.categories.find((c) => c.name === category)?.amount ?? 0,
  }));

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
  const places = (selected && d.placesByCategory[selected]) || [];
  // Transactions of the selected category in the same pay period, optionally narrowed to one place.
  const txHref = (place?: string) => {
    const q = new URLSearchParams({ cat: selected ?? "" });
    if (offset) q.set("p", String(offset));
    if (place) {
      q.set("q", place);
      q.set("all", "0");
    }
    return `/transactions?${q}`;
  };

  const top = d.categories[0];
  const notes: string[] = [];
  if (d.food.count > 0 && d.food.pastPerDay) {
    const diff = pct(d.food.perDay, d.food.pastPerDay);
    if (Math.abs(diff) >= 5) notes.push(`Makan per hari ${diff > 0 ? "naik" : "turun"} ${Math.abs(diff)}% dari periode lalu`);
  }
  if (d.pastAverage && !d.running) {
    const diff = pct(d.total, d.pastAverage);
    if (Math.abs(diff) >= 5) notes.push(`Total ${diff > 0 ? "lebih besar" : "lebih kecil"} ${Math.abs(diff)}% dari rata-rata`);
  }

  return (
    <div className="space-y-6">
      <PeriodHeader period={d.period} offset={offset} view="analisis" now={new Date()} />

      <div className="px-1">
        <p className="text-sm text-muted">Pengeluaran{d.running ? ` ${Math.ceil(d.days)} hari` : ""}</p>
        <Money value={d.total} className="mt-1 block text-[32px] leading-tight font-semibold tracking-tight" />
        <p className="text-xs text-muted">
          {d.pastAverage !== null && <>rata-rata <Money value={d.pastAverage} /> per periode</>}
          {d.pastAverage !== null && d.invested > 0 && " · "}
          {d.invested > 0 && <>investasi <Money value={d.invested} /></>}
        </p>
      </div>

      {runway && <RunwayCard r={runway} />}

      {!d.running && d.income > 0 && (
        <Section title="Rapor periode">
          <div className="card space-y-4">
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <p className="text-muted">Masuk</p>
                <Money value={d.income} className="mt-0.5 block text-sm" />
              </div>
              <div>
                <p className="text-muted">Terpakai</p>
                <Money value={d.total + d.invested} className="mt-0.5 block text-sm" />
              </div>
              <div>
                <p className="text-muted">Sisa</p>
                <Money value={d.left} className={`mt-0.5 block text-sm ${d.left < 0 ? "text-expense" : "text-income"}`} />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs text-muted">
                <span>Terpakai {Math.round(((d.total + d.invested) / d.income) * 100)}% dari pemasukan</span>
                {d.invested > 0 && <span>investasi {formatRp(d.invested)}</span>}
              </div>
              <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-soft">
                <div className="bg-ink/70" style={{ width: `${Math.min(100, (d.total / d.income) * 100)}%` }} />
                <div className="bg-accent" style={{ width: `${Math.min(100, (d.invested / d.income) * 100)}%` }} />
              </div>
            </div>
            {budgetResults.length > 0 && (
              <div className="space-y-2 border-t border-line pt-3">
                {budgetResults.map((b) => {
                  const ok = b.spent <= b.limit;
                  return (
                    <div key={b.category} className="flex items-center gap-2 text-sm">
                      <span className={`flex h-5 w-5 items-center justify-center rounded-full ${ok ? "bg-income/15 text-income" : "bg-expense/15 text-expense"}`}>
                        <Icon name={ok ? "check" : "close"} className="h-3 w-3" />
                      </span>
                      <span className="flex-1 truncate">{b.category}</span>
                      <span className="text-xs text-muted tabular-nums">{formatRp(b.spent)} / {formatRp(b.limit)}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Section>
      )}

      {d.total > 0 && (
        <div className="grid grid-cols-2 gap-2 [&>*:last-child:nth-child(odd)]:col-span-2">
          {top && (
            <Tile icon={top.name} label="Terbanyak" value={top.name} sub={`${Math.round(top.share * 100)}% · ${formatRp(top.amount)}`} />
          )}
          {d.food.count > 0 && (
            <Tile icon="Makan & Minum" label="Makan per hari" value={formatRp(d.food.perDay)} sub={`${d.food.count}× · ${formatRp(d.food.perMeal)}/beli`} />
          )}
          {d.food.projected !== null && d.food.count > 0 && (
            <Tile icon="calendar" label="Makan sampai gajian" value={formatRp(d.food.projected)} sub="kalau begini terus" />
          )}
          {d.variableTop && d.variableTop.name !== top?.name ? (
            <Tile icon={d.variableTop.name} label="Di luar rutin" value={d.variableTop.name} sub={formatRp(d.variableTop.amount)} />
          ) : d.peakDay ? (
            <Tile icon="clock" label="Paling boros" value={d.peakDay.name} sub={formatRp(d.peakDay.amount)} />
          ) : null}
        </div>
      )}
      {notes.length > 0 && <p className="px-1 text-sm text-muted">{notes.join(" · ")}</p>}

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

      {selected && places.length > 0 && (
        <Section title={`Tempat ${selected}`}>
          <div className="card divide-y divide-line py-0">
            {places.slice(0, PLACES_SHOWN).map((m) => (
              <Link key={m.name} href={txHref(m.name === "Tanpa tempat" ? undefined : m.name)} className="flex h-12 items-center justify-between gap-3 text-sm">
                <span className="min-w-0 truncate">
                  {m.name}
                  {m.count > 1 && <span className="text-muted"> · {m.count}×</span>}
                </span>
                <Money value={m.amount} className="shrink-0" />
              </Link>
            ))}
            <Link href={txHref()} className="flex h-12 items-center justify-between text-sm text-accent">
              <span>
                Semua transaksi {selected}
                {places.length > PLACES_SHOWN && ` (${places.length} tempat)`}
              </span>
              <Icon name="chevron" className="h-4 w-4" />
            </Link>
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

function Tile({ icon, label, value, sub }: { icon: string; label: string; value: string; sub: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-3">
      <div className="flex items-center gap-1.5 text-xs text-muted">
        <Icon name={icon} className="h-3.5 w-3.5" />
        {label}
      </div>
      <p className="mt-1.5 truncate text-[15px] font-medium tabular-nums">{value}</p>
      <p className="truncate text-xs text-muted tabular-nums">{sub}</p>
    </div>
  );
}

function RunwayCard({ r }: { r: NonNullable<Awaited<ReturnType<typeof getRunway>>> }) {
  return (
    <Section title="Daya tahan uang">
      <div className="card space-y-3">
        <div className="flex items-start gap-3">
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${r.reachesPayday ? "bg-income/15 text-income" : "bg-expense/15 text-expense"}`}>
            <Icon name={r.reachesPayday ? "check" : "clock"} />
          </span>
          <div className="min-w-0">
            {r.reachesPayday ? (
              <>
                <p className="text-[15px]">Cukup sampai gajian {formatDate(r.payday)}</p>
                <p className="text-xs text-muted">Perkiraan sisa sebelum gajian {formatRp(r.leftAtPayday)}</p>
              </>
            ) : (
              <>
                <p className="text-[15px] text-expense">Habis sekitar {formatDate(r.emptyWithSalary!)}</p>
                <p className="text-xs text-muted">{r.daysShortOfPayday} hari sebelum gajian {formatDate(r.payday)}. Kurangi belanja harian atau tunda pengeluaran</p>
              </>
            )}
          </div>
        </div>
        <div className="flex items-center justify-between border-t border-line pt-3 text-sm">
          <span className="text-muted">Batas belanja harian agar cukup</span>
          <span className={`tabular-nums ${r.dailyPace > r.safeDaily ? "text-expense" : ""}`}>{formatRp(r.safeDaily)}</span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted">Tanpa gaji, bertahan</span>
          <span className="tabular-nums">
            {r.emptyWithoutIncome ? `${r.daysWithoutIncome} hari · ${formatDate(r.emptyWithoutIncome)}` : "lebih dari 6 bulan"}
          </span>
        </div>
        <p className="text-xs text-muted">
          Dari saldo {formatRp(r.money)}, belanja harian sekitar {formatRp(r.dailyPace)}, potongan rutin dan tagihan yang akan datang
        </p>
      </div>
    </Section>
  );
}
