import { cacheLife } from "next/cache";

// Public holidays and cuti bersama (SKB 3 Menteri). Payday moves back past these days.
const SOURCE = "https://raw.githubusercontent.com/guangrei/APIHariLibur_V2/main/calendar.json";

// Used when the source is unreachable, or for years it does not cover yet.
const FALLBACK = [
  "2026-01-01", "2026-01-16", "2026-02-16", "2026-02-17", "2026-03-18", "2026-03-19", "2026-03-20",
  "2026-03-21", "2026-03-22", "2026-03-23", "2026-03-24", "2026-04-03", "2026-04-05", "2026-05-01",
  "2026-05-14", "2026-05-15", "2026-05-27", "2026-05-28", "2026-05-31", "2026-06-01", "2026-06-16",
  "2026-08-17", "2026-08-25", "2026-12-24", "2026-12-25",
  "2027-01-01", "2027-01-05", "2027-02-05", "2027-02-06", "2027-03-08", "2027-03-09", "2027-03-10",
  "2027-03-11", "2027-03-12", "2027-03-15", "2027-03-25", "2027-03-26", "2027-05-01", "2027-05-06",
  "2027-05-17", "2027-05-18", "2027-05-19", "2027-05-20", "2027-06-01", "2027-06-06", "2027-08-15",
  "2027-08-17", "2027-12-24", "2027-12-25",
];

let active = new Set(FALLBACK);

export const isHoliday = (isoDate: string) => active.has(isoDate);

// Throws on failure so a bad response is never cached; the caller falls back instead.
async function fetchHolidays(): Promise<string[]> {
  "use cache";
  cacheLife("days");
  const res = await fetch(SOURCE, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`Holiday source returned ${res.status}`);
  const data: Record<string, { holiday?: boolean }> = await res.json();
  // Only days that can move payday matter (the 18th–25th); this also bounds what a tampered file could do.
  const dates = Object.keys(data).filter((k) => /^\d{4}-\d{2}-(1[89]|2[0-5])$/.test(k) && data[k]?.holiday === true);
  if (dates.length < 3 || dates.length > 200) throw new Error(`Holiday source looks wrong (${dates.length} dates)`);
  return dates;
}

/** Loads holidays from the source, keeping fallback dates for any year the source does not cover. */
export async function loadHolidays() {
  try {
    const fetched = await fetchHolidays();
    const years = new Set(fetched.map((d) => d.slice(0, 4)));
    active = new Set([...fetched, ...FALLBACK.filter((d) => !years.has(d.slice(0, 4)))]);
  } catch (err) {
    console.error("Holiday source unavailable, using fallback list", err);
    active = new Set(FALLBACK);
  }
}
