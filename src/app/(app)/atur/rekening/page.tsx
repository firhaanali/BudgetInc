import { Suspense } from "react";
import { requirePageSession } from "@/lib/session";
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
  await requirePageSession();
  const balances = await getAccountBalances();
  return (
    <div className="space-y-3">
      <AccountsEditor
        accounts={balances.flatMap(({ name, balance, kind, due_day, close_day }) =>
          // Friend debts are managed under Rencana, not as bank accounts.
          kind === "cash" || kind === "credit" ? [{ name, balance, kind, due_day, close_day }] : [],
        )}
      />
      <p className="px-1 text-xs text-muted">Isi saldo sekali, selanjutnya bergerak otomatis dari transaksi</p>
    </div>
  );
}
