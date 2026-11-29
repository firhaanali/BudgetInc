import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getTransaction } from "@/lib/data";
import { getAccounts } from "@/lib/accounts";
import { loadHolidays } from "@/lib/holidays";
import { paydaysAround } from "@/lib/time";
import { TxForm } from "@/components/tx-form";
import { PageLoading, PageTitle } from "@/components/ui";
import { toWibInput } from "@/lib/format";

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
  const id = Number((await params).id);
  const [tx, accounts] = await Promise.all([Number.isInteger(id) ? getTransaction(id) : undefined, getAccounts(), loadHolidays()]);
  if (!tx) notFound();
  const now = new Date();
  return (
    <TxForm
      initial={{ ...tx, occurred_at: toWibInput(tx.occurred_at) }}
      accounts={accounts}
      today={toWibInput(now).slice(0, 10)}
      paydays={paydaysAround(now)}
    />
  );
}
