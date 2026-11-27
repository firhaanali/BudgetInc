import { Suspense } from "react";
import { headers } from "next/headers";
import { logout } from "@/app/actions";
import { getSettings } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { payday, wibParts } from "@/lib/time";
import { PageLoading, PageTitle } from "@/components/ui";
import { SettingsForm } from "@/components/settings-form";

export default function SettingsPage() {
  return (
    <>
      <PageTitle>Atur</PageTitle>
      <Suspense fallback={<PageLoading />}>
        <Settings />
      </Suspense>
    </>
  );
}

async function Settings() {
  const [settings, h] = await Promise.all([getSettings(), headers()]);
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  const endpoint = `${proto}://${host}/api/ingest`;
  const { year, month } = wibParts(new Date());
  const nextPaydays = [0, 1, 2].map((i) => payday(year, month + i));

  return (
    <div className="space-y-4">
      <SettingsForm salary={settings.salary_amount} />
      <p className="px-1 text-xs text-muted">Gajian berikutnya: {nextPaydays.map(formatDate).join(", ")}</p>

      <section className="card space-y-3 text-sm">
        <h2 className="font-semibold">Hubungkan iPhone (Shortcuts)</h2>
        <Field label="URL" value={endpoint} />
        <details>
          <summary className="cursor-pointer text-muted">Tampilkan token</summary>
          <Field label="Header Authorization" value={`Bearer ${process.env.INGEST_TOKEN ?? "(INGEST_TOKEN belum diatur)"}`} />
        </details>

        <Guide title="1. Email QRIS OCTO tercatat otomatis">
          <li>Buka Shortcuts → <b>Automation</b> → <b>+</b> → <b>Email</b>.</li>
          <li>Di <b>Sender</b>, pilih alamat email notifikasi CIMB Niaga (lihat dari email transaksi yang biasa masuk). Pilih <b>Run Immediately</b>.</li>
          <li>Buat shortcut baru, tambahkan aksi <b>Get Contents of URL</b>: isi URL di atas, Method <b>POST</b>, Headers <code>Authorization</code> = nilai token, Request Body <b>JSON</b> dengan key <code>email</code> berisi variabel <b>Shortcut Input</b> (pilih bagian isi email/Body jika ditawarkan).</li>
          <li>Opsional: tambahkan <b>Get Dictionary Value</b> key <code>message</code>, lalu <b>Show Notification</b> supaya muncul konfirmasi.</li>
        </Guide>

        <Guide title="2. Catat cepat lewat Siri / Action Button">
          <li>Buat shortcut baru bernama <b>Catat pengeluaran</b>.</li>
          <li>Tambahkan <b>Dictate Text</b> (atau <b>Ask for Input</b> untuk mengetik).</li>
          <li>Tambahkan <b>Get Contents of URL</b> seperti di atas, tapi key JSON-nya <code>text</code> berisi hasil Dictate Text.</li>
          <li>Tambahkan <b>Get Dictionary Value</b> <code>message</code> → <b>Show Notification</b>.</li>
          <li>Pakai dengan bilang &ldquo;Hey Siri, catat pengeluaran&rdquo;, lalu ucapkan &ldquo;bensin tiga puluh ribu&rdquo;. Bisa juga dipasang di Action Button atau widget lock screen.</li>
        </Guide>
      </section>

      <form action={logout}>
        <button className="btn-ghost w-full">Keluar</button>
      </form>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-0.5 select-all break-all rounded-lg bg-soft px-2.5 py-2 font-mono text-xs">{value}</p>
    </div>
  );
}

function Guide({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-line pt-3">
      <h3 className="mb-1.5 font-medium">{title}</h3>
      <ol className="list-decimal space-y-1.5 pl-5 text-muted">{children}</ol>
    </div>
  );
}
