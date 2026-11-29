import { Suspense } from "react";
import { connection } from "next/server";
import { headers } from "next/headers";
import { getRecurringOverview, getSettings } from "@/lib/data";
import { formatDate, formatMonth } from "@/lib/format";
import { monthKey, payday, periodOf, wibParts } from "@/lib/time";
import { Money, PageLoading, PageTitle, Section } from "@/components/ui";
import { RecurringForm } from "@/components/recurring-form";
import { CopyField, DeleteRecurringButton, SalaryForm } from "@/components/client-bits";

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
  const [items, settings, h] = await Promise.all([getRecurringOverview(now), getSettings(), headers()]);
  const { year, month } = wibParts(now);
  const nextPay = periodOf(now).end;
  const monthlyTotal = items.filter((i) => i.r.active).reduce((s, i) => s + i.r.amount, 0);

  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const accessLink = `${origin}/open#k=${process.env.ACCESS_KEY ?? ""}`;

  return (
    <div className="space-y-8">
      <Section title="Gaji">
        <SalaryForm salary={settings.salary_amount} />
        <p className="mt-2 text-xs text-muted">
          Tercatat {formatDate(nextPay)} pukul 02.00, lalu {formatDate(payday(year, month + 2))}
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
            <RecurringForm currentMonth={monthKey(year, month)} />
          </details>
        </div>
      </Section>

      <Section title="iPhone">
        <div className="card divide-y divide-line py-0">
          <CopyField label="Link akses" value={accessLink} secret />
          <CopyField label="URL Shortcuts" value={`${origin}/api/ingest`} />
          <CopyField label="Token" value={`Bearer ${process.env.INGEST_TOKEN ?? ""}`} secret />
          <details className="py-4 text-sm">
            <summary className="cursor-pointer list-none text-accent">Cara pasang Shortcuts</summary>
            <div className="mt-3 space-y-3 text-muted">
              <p>
                <span className="text-ink">Email QRIS.</span> Automation → Email → pengirim CIMB Niaga → Run Immediately. Aksi:
                Get Contents of URL, POST, header <code>Authorization</code> = token, body JSON <code>email</code> = isi email.
              </p>
              <p>
                <span className="text-ink">Siri.</span> Shortcut &ldquo;Catat pengeluaran&rdquo;: Dictate Text → Get Contents of URL
                dengan body JSON <code>text</code> → Show Notification dari <code>message</code>.
              </p>
            </div>
          </details>
        </div>
      </Section>
    </div>
  );
}
