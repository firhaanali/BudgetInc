import Link from "next/link";
import { Suspense } from "react";
import { requirePageSession } from "@/lib/session";
import { getWishlist, type Verdict } from "@/lib/wishlist";
import { formatDate, formatMonth, formatRp } from "@/lib/format";
import { Money, PageLoading, PageTitle, Section } from "@/components/ui";
import { WishForm } from "@/components/wish-form";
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
  const w = await getWishlist();

  return (
    <div className="space-y-6">
      <section className="hero p-5">
        <p className="text-sm text-white/70">Aman dibelanjakan sampai {formatDate(w.nextPayday)}</p>
        <Money value={w.spendable} className={`mt-1 block text-[34px] leading-tight font-semibold tracking-tight ${w.spendable < 0 ? "text-[#ffb4a2]" : ""}`} />
        <p className="mt-1 text-xs text-white/60">Sudah dikurangi tagihan, belanja harian, dan cadangan {formatRp(w.cushion)}</p>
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
