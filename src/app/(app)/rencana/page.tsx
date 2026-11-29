import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { getWishlist, type Verdict } from "@/lib/wishlist";
import { formatDate, formatMonth, formatRp } from "@/lib/format";
import { Money, PageLoading, PageTitle, Section } from "@/components/ui";
import { WishForm } from "@/components/wish-form";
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
  await connection();
  const w = await getWishlist();

  return (
    <div className="space-y-8">
      <section>
        <p className="text-sm text-muted">Aman dibelanjakan sampai gajian {formatDate(w.nextPayday)}</p>
        <Money value={w.spendable} className={`mt-1 block text-[32px] leading-tight font-semibold tracking-tight ${w.spendable < 0 ? "text-expense" : ""}`} />
        <p className="mt-1 text-xs text-muted">
          {w.usesBalances ? "Saldo" : "Sisa uang"} dikurangi potongan rutin, tagihan yang jatuh tempo, belanja harian, dan cadangan {formatRp(w.cushion)}
        </p>
        <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4 text-sm">
          <div>
            <dt className="text-muted">Akhir periode ini</dt>
            <dd><Money value={w.projectedEnd} className={w.projectedEnd < 0 ? "text-expense" : ""} /></dd>
          </div>
          <div>
            <dt className="text-muted">Sisa gaji periode depan</dt>
            <dd>
              {w.hasSalary ? (
                <Money value={w.nextSavings} className={w.nextSavings < 0 ? "text-expense" : ""} />
              ) : (
                <Link href="/atur" className="text-accent">Isi gaji dulu</Link>
              )}
            </dd>
          </div>
        </dl>
      </section>

      <Section title="Wishlist">
        <div className="card space-y-4">
          <WishForm />
          {w.items.length > 0 && (
            <div className="divide-y divide-line border-t border-line">
              {w.items.map((item) => (
                <div key={item.id} className="py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="min-w-0 truncate">
                      {item.name}
                      {item.need && <span className="text-xs text-muted"> · kebutuhan</span>}
                    </p>
                    <Money value={item.price} className="shrink-0" />
                  </div>
                  <div className="mt-1 flex items-start justify-between gap-3">
                    <VerdictText verdict={item.verdict} bigWant={item.bigWant} />
                    <div className="flex shrink-0 gap-3 text-sm">
                      <form action={markWishBought}>
                        <input type="hidden" name="id" value={item.id} />
                        <button className="text-accent">Dibeli</button>
                      </form>
                      <form action={deleteWish}>
                        <input type="hidden" name="id" value={item.id} />
                        <button className="text-muted">Hapus</button>
                      </form>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <p className="mt-2 text-xs text-muted">Kebutuhan didahulukan, lalu yang termurah</p>
      </Section>
    </div>
  );
}

function VerdictText({ verdict, bigWant }: { verdict: Verdict; bigWant: boolean }) {
  const hint = bigWant ? ", lebih dari 30% gaji, tunda 7 hari dulu" : "";
  if (verdict.kind === "now") return <p className="text-sm text-income">Aman dibeli{hint}</p>;
  if (verdict.kind === "no") return <p className="text-sm text-expense">Belum terjangkau</p>;
  return (
    <p className="text-sm text-muted">
      {verdict.periods === 1 ? `Setelah gajian ${formatDate(verdict.date)}` : `Nabung ${verdict.periods} periode, ${formatMonth(verdict.date)}`}
      {hint}
    </p>
  );
}
