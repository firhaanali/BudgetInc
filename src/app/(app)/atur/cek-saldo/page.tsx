import { Suspense } from "react";
import { requirePageSession } from "@/lib/session";
import { getAccountBalances } from "@/lib/accounts";
import { getSettings } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { PageLoading, PageTitle } from "@/components/ui";
import { ReconcileForm } from "@/components/reconcile-form";

export default function CekSaldoPage() {
  return (
    <>
      <PageTitle back="/atur">Cek saldo</PageTitle>
      <Suspense fallback={<PageLoading />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  await requirePageSession();
  const [balances, settings] = await Promise.all([getAccountBalances(), getSettings()]);
  const accounts = balances.flatMap((a) => (a.kind === "cash" && a.balance !== null ? [{ name: a.name, balance: a.balance }] : []));
  return (
    <div className="space-y-3">
      <p className="px-1 text-xs text-muted">
        Isi saldo yang terlihat di app bank, e-wallet, dan dompet. Kosongkan yang tidak ingin dicek. Selisihnya dicatat sebagai
        pengeluaran atau pemasukan lain supaya saldo dan analisis tetap cocok
        {settings.reconciled_at ? `. Terakhir dicek ${formatDate(settings.reconciled_at)}` : ""}
      </p>
      {accounts.length ? <ReconcileForm accounts={accounts} /> : <p className="px-1 text-sm text-muted">Isi saldo rekening dulu di Atur → Rekening</p>}
    </div>
  );
}
