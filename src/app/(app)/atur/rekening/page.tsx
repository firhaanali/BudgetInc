import { Suspense } from "react";
import { connection } from "next/server";
import { getAccountBalances } from "@/lib/accounts";
import { PageLoading, PageTitle } from "@/components/ui";
import { AccountsEditor } from "@/components/client-bits";

export default function RekeningPage() {
  return (
    <>
      <PageTitle back="/atur">Rekening</PageTitle>
      <Suspense fallback={<PageLoading />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  await connection();
  const balances = await getAccountBalances();
  return (
    <div className="space-y-3">
      <AccountsEditor accounts={balances.map(({ name, balance, kind, due_day }) => ({ name, balance, kind, due_day }))} />
      <p className="px-1 text-xs text-muted">Isi saldo sekali, selanjutnya bergerak otomatis dari transaksi</p>
    </div>
  );
}
