import { Suspense } from "react";
import { requirePageSession } from "@/lib/session";
import { listBackups } from "@/lib/backup";
import { PageLoading, PageTitle } from "@/components/ui";
import { BackupButton } from "@/components/backup-button";
import { Icon } from "@/components/icons";

const when = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default function CadanganPage() {
  return (
    <>
      <PageTitle back="/atur">Cadangan data</PageTitle>
      <Suspense fallback={<PageLoading />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  await requirePageSession();
  const backups = await listBackups();
  return (
    <div className="space-y-4">
      <p className="px-1 text-xs text-muted">
        Semua data disimpan otomatis setiap Minggu ke penyimpanan privat terpisah dari database. 8 cadangan terakhir disimpan
      </p>
      {backups.length > 0 ? (
        <div className="card divide-y divide-line py-0">
          {backups.map((b) => (
            <a key={b.pathname} href={`/api/backup?name=${encodeURIComponent(b.pathname)}`} className="flex h-14 items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-soft text-muted">
                <Icon name="download" />
              </span>
              <span className="flex-1 text-[15px] tabular-nums">{when.format(b.uploadedAt)}</span>
              <span className="text-xs text-muted tabular-nums">{Math.max(1, Math.round(b.size / 1024))} KB</span>
            </a>
          ))}
        </div>
      ) : (
        <p className="px-1 text-sm text-muted">Belum ada cadangan</p>
      )}
      <BackupButton />
    </div>
  );
}
