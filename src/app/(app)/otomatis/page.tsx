import { Suspense } from "react";
import { connection } from "next/server";
import { headers } from "next/headers";
import { getRecurringOverview, getSettings } from "@/lib/data";
import { loadHolidays } from "@/lib/holidays";
import { getAccountBalances } from "@/lib/accounts";
import { formatDate, formatMonth } from "@/lib/format";
import { monthKey, periodOf, wibParts } from "@/lib/time";
import { Money, PageLoading, PageTitle, Section } from "@/components/ui";
import { RecurringForm } from "@/components/recurring-form";
import { AccountsEditor, CopyField, DeleteRecurringButton, SalaryForm } from "@/components/client-bits";

export default function OtomatisPage() {
  return (
    <>
      <PageTitle>Otomatis</PageTitle>
      <Suspense fallback={<PageLoading />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  await connection();
  const now = new Date();
  const [items, settings, h, balances] = await Promise.all([getRecurringOverview(now), getSettings(), headers(), getAccountBalances(), loadHolidays()]);
  const accounts = balances.map((b) => b.name);
  const { year, month } = wibParts(now);
  const nextPay = periodOf(now).end;
  const afterPay = periodOf(nextPay).end;
  const monthlyTotal = items.filter((i) => i.r.active).reduce((s, i) => s + i.r.amount, 0);

  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const accessLink = `${origin}/open#k=${process.env.ACCESS_KEY ?? ""}`;

  return (
    <div className="space-y-8">
      <Section title="Gaji">
        <SalaryForm salary={settings.salary_amount} />
        <p className="mt-2 text-xs text-muted">
          Gajian berikutnya {formatDate(nextPay)} pukul 02.00, lalu {formatDate(afterPay)}
        </p>
      </Section>

      <Section title="Potongan rutin" action={monthlyTotal > 0 ? <span className="text-sm text-muted tabular-nums"><Money value={monthlyTotal} />/bln</span> : undefined}>
        <div className="card py-0">
          <div className="divide-y divide-line">
            {items.map(({ r, next, progress }) => (
              <div key={r.id} className="py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate">{r.name}</p>
                    <p className="truncate text-xs text-muted">
                      Tgl {r.day_of_month}
                      {progress ? ` · sisa ${progress.remaining}× · lunas ${formatMonth(new Date(`${r.end_month}T12:00:00+07:00`))}` : ""}
                      {!progress && next ? ` · berikutnya ${formatDate(next)}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Money value={r.amount} />
                    <DeleteRecurringButton id={r.id} name={r.name} />
                  </div>
                </div>
                {progress && (
                  <div className="mt-2 mr-9 h-1 rounded-full bg-soft">
                    <div className="h-1 rounded-full bg-accent" style={{ width: `${(progress.paid / progress.total) * 100}%` }} />
                  </div>
                )}
              </div>
            ))}
          </div>
          <details className={`group py-4 ${items.length ? "border-t border-line" : ""}`}>
            <summary className="cursor-pointer list-none text-sm text-accent">Tambah cicilan, langganan, atau tagihan</summary>
            <RecurringForm currentMonth={monthKey(year, month)} accounts={accounts} />
          </details>
        </div>
      </Section>

      <Section title="Rekening" id="rekening">
        <AccountsEditor accounts={balances} />
      </Section>

      <Section title="Catat otomatis dari email bank">
        <div className="card space-y-4 text-sm">
          <p className="text-muted">
            iPhone tidak mengizinkan app lain membaca notifikasi OCTO. Jalannya lewat email: setiap transaksi, CIMB mengirim
            email, lalu Shortcuts meneruskannya ke sini dan AI mencatatnya.
          </p>
          <Step n={1}>Di OCTO Mobile, aktifkan notifikasi transaksi via email. Pastikan email itu masuk di app Mail iPhone.</Step>
          <Step n={2}>Shortcuts → Automation → baru → Email. Pengirim: alamat email CIMB Niaga. Pilih Run Immediately.</Step>
          <Step n={3}>
            Tambah aksi Get Contents of URL. Method POST, Request Body JSON dengan kunci <code>email</code> berisi Shortcut Input.
            <div className="mt-2 divide-y divide-line rounded-xl border border-line px-3">
              <CopyField label="URL" value={`${origin}/api/ingest`} />
              <CopyField label="Header Authorization" value={`Bearer ${process.env.INGEST_TOKEN ?? ""}`} secret />
            </div>
          </Step>
          <details>
            <summary className="cursor-pointer list-none text-accent">Catat lewat Siri</summary>
            <p className="mt-2 text-muted">
              Buat shortcut &ldquo;Catat pengeluaran&rdquo;: Dictate Text → Get Contents of URL yang sama, tapi kuncinya{" "}
              <code>text</code> → Show Notification berisi <code>message</code> dari hasilnya.
            </p>
          </details>
        </div>
      </Section>

      <Section title="Masuk di perangkat lain">
        <div className="card py-0">
          <CopyField label="Link akses" value={accessLink} secret />
        </div>
      </Section>
    </div>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-soft font-mono text-xs text-muted">{n}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
