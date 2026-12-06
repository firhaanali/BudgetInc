import { Suspense } from "react";
import { requirePageSession } from "@/lib/session";
import { headers } from "next/headers";
import { PageLoading, PageTitle, Section } from "@/components/ui";
import { CopyField } from "@/components/client-bits";
import { widgetScript } from "@/lib/widget-script";

export default function IphonePage() {
  return (
    <>
      <PageTitle back="/atur">iPhone</PageTitle>
      <Suspense fallback={<PageLoading />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  await requirePageSession();
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;

  return (
    <div className="space-y-6">
      <Section title="Catat otomatis dari email bank">
        <div className="card space-y-3 text-sm">
          <Step n={1}>Aktifkan notifikasi transaksi lewat email di app bank Anda, emailnya masuk ke app Mail</Step>
          <Step n={2}>Shortcuts → Automation → Email dari alamat pengirim bank → Run Immediately</Step>
          <Step n={3}>Get Contents of URL · POST · JSON <code>email</code> = Shortcut Input</Step>
          <div className="divide-y divide-line rounded-xl bg-soft px-3">
            <CopyField label="URL" value={`${origin}/api/ingest`} />
            <CopyField label="Authorization" value={`Bearer ${process.env.INGEST_TOKEN ?? ""}`} secret />
          </div>
        </div>
      </Section>

      <Section title="Widget saldo">
        <div className="card space-y-3 text-sm">
          <Step n={1}>Pasang app Scriptable dari App Store (gratis)</Step>
          <Step n={2}>Buat script baru, tempel script di bawah, jalankan sekali lalu isi token widget</Step>
          <Step n={3}>Tambah widget Scriptable di layar utama, pilih script ini</Step>
          <div className="divide-y divide-line rounded-xl bg-soft px-3">
            <CopyField label="Script widget" value={widgetScript(origin)} />
            <CopyField label="Token widget (hanya baca)" value={process.env.SUMMARY_TOKEN ?? ""} secret />
          </div>
        </div>
      </Section>

      <Section title="Catat cepat (widget Shortcuts)">
        <div className="card text-sm">
          <Step n={1}>Ask for Input → URL yang sama dengan JSON <code>text</code> → Show Notification <code>message</code>, lalu pasang sebagai widget Shortcuts</Step>
        </div>
      </Section>

      <Section title="Siri">
        <div className="card text-sm">
          <Step n={1}>Dictate Text → URL yang sama dengan JSON <code>text</code> → Show Notification <code>message</code></Step>
        </div>
      </Section>

      <Section title="Perangkat lain">
        <div className="card py-0">
          <CopyField label="Link akses" value={`${origin}/open#k=${process.env.ACCESS_KEY ?? ""}`} secret />
        </div>
      </Section>
    </div>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-soft font-mono text-[11px] text-muted">{n}</span>
      <p className="min-w-0 flex-1 leading-5">{children}</p>
    </div>
  );
}
