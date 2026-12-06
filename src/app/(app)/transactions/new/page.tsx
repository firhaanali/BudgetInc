import { Suspense } from "react";
import { requirePageSession } from "@/lib/session";
import { TxForm } from "@/components/tx-form";
import { getAccounts } from "@/lib/accounts";
import { paydaysAround } from "@/lib/time";
import { PageLoading, PageTitle } from "@/components/ui";
import { toWibInput } from "@/lib/format";

export default function NewTransactionPage() {
  return (
    <>
      <PageTitle back="/transactions">Tambah</PageTitle>
      <Suspense fallback={<PageLoading />}>
        <Form />
      </Suspense>
    </>
  );
}

async function Form() {
  await requirePageSession();
  const now = new Date();
  const accounts = await getAccounts();
  return <TxForm initial={{ type: "expense", occurred_at: toWibInput(now) }} accounts={accounts} today={toWibInput(now).slice(0, 10)} paydays={paydaysAround(now)} />;
}
