import { Suspense } from "react";
import { requirePageSession } from "@/lib/session";
import { getRecurringOverview, getSettings } from "@/lib/data";
import { getAccountBalances } from "@/lib/accounts";
import { getBudgetLimits } from "@/lib/budgets";
import { formatRp } from "@/lib/format";
import { wibDay } from "@/lib/time";
import { NavRow, PageLoading, PageTitle } from "@/components/ui";

export default function AturPage() {
  return (
    <>
      <PageTitle>Atur</PageTitle>
      <Suspense fallback={<PageLoading />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  await requirePageSession();
  const now = new Date();
  const [items, settings, accounts, limits] = await Promise.all([getRecurringOverview(now), getSettings(), getAccountBalances(), getBudgetLimits()]);
  const monthly = items.filter((i) => i.r.active).reduce((s, i) => s + i.r.amount, 0);

  return (
    <div className="space-y-6">
      <div className="card divide-y divide-line py-0">
        <NavRow href="/atur/rekening" icon="bank" label="Rekening" value={`${accounts.filter((a) => a.kind === "cash" || a.kind === "credit").length}`} />
        <NavRow href="/atur/rutin" icon="repeat" label="Gaji & potongan rutin" value={monthly ? `${formatRp(monthly)}/bln` : undefined} />
        <NavRow href="/atur/batas" icon="gauge" label="Batas pengeluaran" value={limits.size ? `${limits.size} kategori` : undefined} />
        <NavRow
          href="/atur/cek-saldo"
          icon="check"
          label="Cek saldo"
          value={settings.reconciled_at ? `${Math.max(0, wibDay(now) - wibDay(settings.reconciled_at))} hari lalu` : "belum pernah"}
        />
      </div>
      <div className="card divide-y divide-line py-0">
        <NavRow href="/atur/notifikasi" icon="bell" label="Notifikasi" />
        <NavRow href="/atur/cadangan" icon="download" label="Cadangan data" />
        <NavRow href="/api/export" icon="download" label="Ekspor semua ke CSV" external />
        <NavRow href="/atur/iphone" icon="phone" label="iPhone & email bank" />
      </div>
      {!settings.salary_amount && <p className="px-1 text-sm text-muted">Isi gaji dulu agar perkiraan dan wishlist bisa dihitung</p>}
    </div>
  );
}
