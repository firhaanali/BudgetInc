import { Suspense } from "react";
import { requirePageSession } from "@/lib/session";
import { PageLoading, PageTitle } from "@/components/ui";
import { PushSettings } from "@/components/push-settings";

export default function NotifikasiPage() {
  return (
    <>
      <PageTitle back="/atur">Notifikasi</PageTitle>
      <Suspense fallback={<PageLoading />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  await requirePageSession();
  return (
    <div className="space-y-3">
      <div className="card">
        <PushSettings publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} />
      </div>
      <ul className="space-y-1 px-1 text-xs text-muted">
        <li>Gaji masuk, setiap gajian</li>
        <li>Potongan rutin, sehari sebelumnya</li>
        <li>Tagihan PayLater, 3 hari dan 1 hari sebelum jatuh tempo</li>
        <li>Batas pengeluaran, saat mencapai 80% dan 100%</li>
        <li>Catatan yang perlu dilengkapi, sekali sehari</li>
        <li>Cek saldo, setiap Minggu</li>
      </ul>
    </div>
  );
}
