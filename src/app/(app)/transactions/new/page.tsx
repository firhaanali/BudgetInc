import { Suspense } from "react";
import { connection } from "next/server";
import { TxForm } from "@/components/tx-form";
import { getAccounts } from "@/lib/accounts";
import { PageLoading, PageTitle } from "@/components/ui";
import { toWibInput } from "@/lib/format";

export default function NewTransactionPage() {
  return (
    <>
      <PageTitle>Tambah transaksi</PageTitle>
      <Suspense fallback={<PageLoading />}>
        <Form />
      </Suspense>
    </>
  );
}

async function Form() {
  await connection();
  return <TxForm initial={{ type: "expense", occurred_at: toWibInput(new Date()) }} accounts={await getAccounts()} />;
}
