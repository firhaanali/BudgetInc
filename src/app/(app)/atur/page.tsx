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
import { AccountsEditor, CopyField, RecurringEditor, SalaryForm } from "@/components/client-bits";

export default function AturPage() {
  return (
    <>
      <PageTitle>Atur</PageTitle>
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
      <Section title="Rekening" id="rekening">
        <AccountsEditor accounts={balances.map(({ name, balance, kind, due_day }) => ({ name, balance, kind, due_day }))} />
      </Section>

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
              <details key={r.id} className="py-3">
                <summary className="cursor-pointer list-none">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate">{r.name}</p>
                      <p className="truncate text-xs text-muted">
                        Tgl {r.day_of_month} · {r.account}
                        {progress ? ` · sisa ${progress.remaining}× · lunas ${formatMonth(new Date(`${r.end_month}T12:00:00+07:00`))}` : ""}
                        {!progress && next ? ` · berikutnya ${formatDate(next)}` : ""}
                      </p>
                    </div>
                    <Money value={r.amount} className="shrink-0" />
                  </div>
                  {progress && (
                    <div className="mt-2 h-1 rounded-full bg-soft">
                      <div className="h-1 rounded-full bg-accent" style={{ width: `${(progress.paid / progress.total) * 100}%` }} />
                    </div>
                  )}
                </summary>
                <RecurringEditor r={r} accounts={accounts} />
              </details>
            ))}
          </div>
          <details className={`group py-4 ${items.length ? "border-t border-line" : ""}`}>
            <summary className="cursor-pointer list-none text-sm text-accent">Tambah cicilan, langganan, atau tagihan</summary>
            <RecurringForm currentMonth={monthKey(year, month)} accounts={accounts} />
          </details>
        </div>
      </Section>

      <Section title="Catat dari email bank">
        <div className="card space-y-4 text-sm">
          <p className="text-muted">iPhone tidak mengizinkan app membaca notifikasi OCTO, jadi transaksi dibaca dari email CIMB lewat Shortcuts.</p>
          <Step n={1}>Aktifkan notifikasi email di OCTO Mobile dan pastikan emailnya masuk ke app Mail.</Step>
          <Step n={2}>Shortcuts → Automation → Email, pengirim CIMB Niaga, Run Immediately.</Step>
          <Step n={3}>
            Aksi Get Contents of URL, POST, JSON <code>email</code> = Shortcut Input.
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
