import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getTransaction } from "@/lib/data";
import { requirePageSession } from "@/lib/session";
import { getAccountBalances, getAccounts } from "@/lib/accounts";
import { paydaysAround } from "@/lib/time";
import { TxForm } from "@/components/tx-form";
import { PageLoading, PageTitle } from "@/components/ui";
import { toWibInput } from "@/lib/format";
import { getRecurring } from "@/lib/schedule";

export default function EditTransactionPage({ params }: PageProps<"/transactions/[id]">) {
  return (
    <>
      <PageTitle back="/transactions">Ubah</PageTitle>
      <Suspense fallback={<PageLoading />}>
        <Edit params={params} />
      </Suspense>
    </>
  );
}

async function Edit({ params }: { params: PageProps<"/transactions/[id]">["params"] }) {
  await requirePageSession();
  const raw = (await params).id;
  const id = /^\d{1,9}$/.test(raw) ? Number(raw) : NaN;
  const [tx, accounts, balances, recurring] = await Promise.all([
    Number.isInteger(id) ? getTransaction(id) : undefined,
    getAccounts(),
    getAccountBalances(),
    getRecurring(true),
  ]);
  if (!tx) notFound();
  const now = new Date();
  const snapshot = balances.find((a) => a.name === tx.account)?.balance_at;
  const beforeSnapshot = snapshot && tx.occurred_at <= snapshot;
  return (
    <>
    {beforeSnapshot && (
      <p className="mb-4 rounded-xl bg-soft px-3 py-2 text-xs text-muted">
        Terjadi sebelum saldo {tx.account} diisi, jadi tidak memotong saldo. Tetap dihitung di analisis
      </p>
    )}
    <TxForm
      initial={{ ...tx, occurred_at: toWibInput(tx.occurred_at) }}
      accounts={accounts}
      today={toWibInput(now).slice(0, 10)}
      paydays={paydaysAround(now)}
      recurring={recurring.map((r) => ({ id: r.id, name: r.name }))}
    />
    </>
  );
}
