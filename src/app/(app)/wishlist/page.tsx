import { Suspense } from "react";
import { connection } from "next/server";
import { getWishlist, type Verdict } from "@/lib/wishlist";
import { formatDate, formatMonth, formatRp } from "@/lib/format";
import { Money, PageLoading, PageTitle, Section } from "@/components/ui";
import { WishForm } from "@/components/wish-form";
import { deleteWish, markWishBought } from "@/app/actions";

export default function WishlistPage() {
  return (
    <>
      <PageTitle>Wishlist</PageTitle>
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
      <header>
        <p className="text-sm text-muted">Aman dibelanjakan sampai gajian {formatDate(w.nextPayday)}</p>
        <Money value={w.spendable} className={`mt-1 block text-[32px] leading-tight font-semibold tracking-tight ${w.spendable < 0 ? "text-expense" : ""}`} />
        <p className="mt-1 text-xs text-muted">
          {w.usesBalances ? "Saldo rekening" : "Sisa uang"} − potongan rutin dan belanja harian sampai gajian − cadangan {formatRp(w.cushion)}
        </p>
      </header>

      <WishForm />

      <Section title="Daftar">
        {w.items.length === 0 ? (
          <p className="text-sm text-muted">Belum ada barang. Kebutuhan didahulukan, lalu yang termurah</p>
        ) : (
          <div className="card divide-y divide-line py-0">
            {w.items.map((item) => (
              <div key={item.id} className="py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate">{item.name}</p>
                    <p className="text-xs text-muted">{item.need ? "Kebutuhan" : "Keinginan"}</p>
                  </div>
                  <Money value={item.price} className="shrink-0" />
                </div>
                <div className="mt-2 flex items-center justify-between gap-3">
                  <VerdictText verdict={item.verdict} bigWant={item.bigWant} />
                  <div className="flex shrink-0 gap-3 text-sm">
                    <form action={markWishBought}>
                      <input type="hidden" name="id" value={item.id} />
                      <button className="text-accent">Sudah beli</button>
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
      </Section>
    </div>
  );
}

function VerdictText({ verdict, bigWant }: { verdict: Verdict; bigWant: boolean }) {
  const hint = bigWant ? " · lebih dari 30% gaji, tunda 7 hari dulu" : "";
  if (verdict.kind === "now") return <p className="text-sm text-income">Aman dibeli{hint}</p>;
  if (verdict.kind === "no") return <p className="text-sm text-expense">Belum terjangkau dengan pengeluaran sekarang</p>;
  return (
    <p className="text-sm text-muted">
      {verdict.periods === 1 ? `Tunggu gajian ${formatDate(verdict.date)}` : `Nabung ${verdict.periods} periode, tercapai ${formatMonth(verdict.date)}`}
      {hint}
    </p>
  );
}
