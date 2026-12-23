import Link from "next/link";
import { Suspense } from "react";
import { requirePageSession } from "@/lib/session";
import { getWishlist, type Verdict } from "@/lib/wishlist";
import { getInvestment } from "@/lib/investment";
import { getFriendDebts } from "@/lib/debts";
import { InvestmentForm } from "@/components/investment-form";
import { formatDate, formatMonth, formatPercent, formatRp } from "@/lib/format";
import { Money, PageLoading, PageTitle, Section } from "@/components/ui";
import { WishForm } from "@/components/wish-form";
import { Debts } from "@/components/debts";
import { Icon } from "@/components/icons";
import { deleteWish, markWishBought } from "@/app/actions";

export default function RencanaPage() {
  return (
    <>
      <PageTitle>Rencana</PageTitle>
      <Suspense fallback={<PageLoading />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  await requirePageSession();
  const [w, inv, debts] = await Promise.all([getWishlist(), getInvestment(), getFriendDebts()]);

  return (
    <div className="space-y-6">
      <section className="hero p-5">
        <p className="text-sm text-white/70">Aman dibelanjakan sampai {formatDate(w.nextPayday)}</p>
        <Money value={w.spendable} className={`mt-1 block text-[34px] leading-tight font-semibold tracking-tight ${w.spendable < 0 ? "text-[#ffb4a2]" : ""}`} />
        <p className="mt-1 text-xs text-white/60">Sudah dikurangi tagihan, jajan harian, dan dana jaga-jaga {formatRp(w.cushion)}</p>
        <dl className="mt-4 grid grid-cols-2 gap-2 border-t border-white/15 pt-3 text-xs">
          <div>
            <dt className="text-white/60">Akhir periode</dt>
            <dd className="mt-0.5 text-sm"><Money value={w.projectedEnd} /></dd>
          </div>
          <div>
            <dt className="text-white/60">Sisa gaji berikutnya</dt>
            <dd className="mt-0.5 text-sm">
              {w.hasSalary ? <Money value={w.nextSavings} /> : <Link href="/atur/rutin" className="underline">Isi gaji</Link>}
            </dd>
          </div>
        </dl>
      </section>

      <details className="card -mt-3 py-0">
        <summary className="flex h-12 cursor-pointer list-none items-center justify-between text-sm">
          <span>Cara hitung</span>
          <Icon name="chevron" className="h-4 w-4 rotate-90 text-muted" />
        </summary>
        <div className="space-y-6 pb-4 text-sm">
          <Step n={1} title={`Perkiraan sisa uang saat gajian ${formatDate(w.nextPayday)}`}>
            <Calc
              rows={[
                [w.usesBalances ? "Uang di semua rekening sekarang" : "Sisa uang periode ini", w.money, w.accounts.map((a) => `${a.name} ${formatRp(a.balance)}`).join(" · ")],
                ...dueRows(w.breakdown.dueNow, "Tidak ada tagihan atau potongan lagi sebelum gajian"),
                [`Jajan & makan ${formatRp(w.breakdown.dailyPace)} × ${w.breakdown.remainingDays} hari lagi`, -w.breakdown.dailyPace * w.breakdown.remainingDays,
                  `Rata-rata pengeluaran harian Anda ${w.breakdown.elapsedDays} hari terakhir`],
              ]}
              total={["Perkiraan sisa saat gajian", w.projectedEnd]}
            />
          </Step>
          <Step n={2} title="Yang aman dipakai belanja tambahan">
            <Calc
              rows={[
                ["Perkiraan sisa saat gajian", w.projectedEnd],
                ["Dana jaga-jaga (10% gaji)", -w.cushion, "Bukan tabungan. Uang ini tetap di rekening untuk kejadian mendadak seperti sakit atau motor rusak"],
              ]}
              total={["Aman dibelanjakan", w.spendable]}
            />
            {w.spendable < 0 && (
              <p className="mt-2 text-xs text-muted">Minus artinya belum ada ruang untuk belanja di luar kebutuhan sampai gajian</p>
            )}
          </Step>
          {w.hasSalary && (
            <Step n={3} title={`Gaji ${formatDate(w.nextPayday)} sampai gajian berikutnya`}>
              <Calc
                rows={[
                  ["Gaji", w.breakdown.salary],
                  ...dueRows(w.breakdown.dueNext, "Tidak ada tagihan atau potongan"),
                  w.breakdown.variableFromHistory
                    ? ["Jajan & makan (rata-rata periode lalu)", -w.breakdown.variableNext]
                    : [`Jajan & makan ${formatRp(w.breakdown.dailyPace)} × ${w.breakdown.nextDays} hari`, -w.breakdown.variableNext],
                ]}
                total={["Sisa yang bisa ditabung", w.nextSavings]}
              />
            </Step>
          )}
          <p className="text-xs text-muted">
            Jajan & makan hanya menghitung pengeluaran harian di bawah Rp250 ribu. Cicilan, tagihan, langganan, dan belanja besar tidak ikut
          </p>
        </div>
      </details>

      {w.payroll && w.payroll.bills.length > 0 && (
        <Section title={`${w.payroll.name} sampai gajian`}>
          <div className="card text-sm">
            <Calc
              rows={[
                [`Saldo ${w.payroll.name} sekarang`, w.payroll.balance],
                ...w.payroll.bills.map((b): Row => [
                  `${b.name} · ${formatDate(b.due)}`,
                  -b.amount,
                  `Sisakan minimal ${formatRp(b.keep)} sampai ${formatDate(b.due)}`,
                ]),
              ]}
              total={[`Bisa dipakai dari ${w.payroll.name}`, w.payroll.free]}
            />
            {w.payroll.free < 0 && (
              <p className="mt-2 text-xs text-muted">Minus artinya tagihan belum tertutup. Pindahkan uang ke {w.payroll.name} sebelum jatuh tempo</p>
            )}
          </div>
        </Section>
      )}

      <Section title="Investasi">
        <Investment inv={inv} />
      </Section>

      <Section title="Utang & piutang">
        <Debts debts={debts} cash={w.cashAccounts} />
      </Section>

      <Section title="Wishlist">
        <div className="card py-0">
          {w.items.length > 0 && (
            <div className="divide-y divide-line">
              {w.items.map((item) => (
                <details key={item.id} className="py-3">
                  <summary className="flex cursor-pointer list-none items-center gap-3">
                    <Status verdict={item.verdict} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px]">{item.name}</p>
                      <p className="truncate text-xs text-muted">
                        <VerdictText verdict={item.verdict} />
                        {item.need ? " · kebutuhan" : ""}
                        {item.bigWant ? " · >30% gaji" : ""}
                      </p>
                    </div>
                    <Money value={item.price} className="shrink-0 text-[15px]" />
                  </summary>
                  <div className="flex gap-2 pt-3 pl-11">
                    <form action={markWishBought} className="flex-1">
                      <input type="hidden" name="id" value={item.id} />
                      <button className="btn-sm w-full">Sudah dibeli</button>
                    </form>
                    <form action={deleteWish}>
                      <input type="hidden" name="id" value={item.id} />
                      <button className="h-9 rounded-lg px-3 text-sm text-muted active:bg-soft">Hapus</button>
                    </form>
                  </div>
                </details>
              ))}
            </div>
          )}
          <details className={`py-3 ${w.items.length ? "border-t border-line" : ""}`} open={w.items.length === 0}>
            <summary className="cursor-pointer list-none text-sm text-accent">+ Tambah barang</summary>
            <div className="pt-3">
              <WishForm />
            </div>
          </details>
        </div>
      </Section>
    </div>
  );
}

function Status({ verdict }: { verdict: Verdict }) {
  const tone = verdict.kind === "now" ? "bg-income/15 text-income" : verdict.kind === "wait" ? "bg-soft text-muted" : "bg-expense/15 text-expense";
  const icon = verdict.kind === "now" ? "check" : verdict.kind === "wait" ? "clock" : "close";
  return (
    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${tone}`}>
      <Icon name={icon} className="h-4 w-4" />
    </span>
  );
}

function VerdictText({ verdict }: { verdict: Verdict }) {
  if (verdict.kind === "now") return <>Aman dibeli</>;
  if (verdict.kind === "no") return <>Belum terjangkau</>;
  return <>{verdict.periods === 1 ? `Setelah gajian ${formatDate(verdict.date)}` : `${verdict.periods} periode lagi · ${formatMonth(verdict.date)}`}</>;
}

type Row = [label: string, value: number, hint?: string];

function dueRows(items: { name: string; due: Date; amount: number }[], empty: string): Row[] {
  if (!items.length) return [[empty, 0]];
  return items.map((i) => [`${i.name} · ${formatDate(i.due)}`, -i.amount]);
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 flex items-center gap-2 font-medium">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-soft text-xs">{n}</span>
        {title}
      </p>
      {children}
    </div>
  );
}

function Calc({ rows, total }: { rows: Row[]; total: [string, number] }) {
  return (
    <div className="space-y-1.5">
      {rows.map(([label, value, hint]) => (
        <div key={label}>
          <div className="flex justify-between gap-3">
            <span className="text-muted">{label}</span>
            <Money value={value} className="shrink-0" />
          </div>
          {hint && <p className="text-xs text-muted/70">{hint}</p>}
        </div>
      ))}
      <div className="flex justify-between gap-3 border-t border-line pt-1.5 font-medium">
        <span>{total[0]}</span>
        <Money value={total[1]} className={`shrink-0 ${total[1] < 0 ? "text-expense" : ""}`} />
      </div>
    </div>
  );
}

function Investment({ inv }: { inv: Awaited<ReturnType<typeof getInvestment>> }) {
  const empty = inv.capital === 0 && !inv.valueAt && !inv.target;
  const tone = inv.gain > 0 ? "text-income" : inv.gain < 0 ? "text-expense" : "text-muted";
  return (
    <div className="card space-y-4">
      {empty ? (
        <p className="text-sm text-muted">
          Catat pembelian seperti biasa, misalnya &ldquo;beli reksadana 500rb dari payroll&rdquo;. Modalnya terhitung otomatis
        </p>
      ) : (
        <>
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-xs text-muted">Nilai sekarang</p>
              <Money value={inv.value} className="mt-0.5 block text-2xl font-semibold" />
            </div>
            {inv.valueAt && (
              <p className={`pb-1 text-sm tabular-nums ${tone}`}>
                {inv.gain > 0 ? "+" : ""}
                {formatRp(inv.gain)} · {formatPercent(inv.gainRate)}
              </p>
            )}
          </div>
          {inv.target && (
            <div>
              <div className="h-1.5 rounded-full bg-soft">
                <div className="h-1.5 rounded-full bg-accent" style={{ width: `${inv.progress! * 100}%` }} />
              </div>
              <p className="mt-1.5 text-xs text-muted tabular-nums">
                {Math.floor(inv.progress! * 100)}% dari target {formatRp(inv.target)} · kurang {formatRp(Math.max(0, inv.target - inv.value))}
              </p>
            </div>
          )}
          <div className="space-y-1.5 border-t border-line pt-3 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-muted">Modal</span>
              <Money value={inv.capital} />
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted">Nilai terakhir diisi</span>
              <span>{inv.valueAt ? formatDate(inv.valueAt) : "belum"}</span>
            </div>
          </div>
        </>
      )}
      <details className="border-t border-line pt-3">
        <summary className="cursor-pointer list-none text-sm text-accent">{empty ? "Atur target" : "Perbarui nilai atau target"}</summary>
        <div className="pt-3">
          <InvestmentForm target={inv.target} />
        </div>
      </details>
    </div>
  );
}
