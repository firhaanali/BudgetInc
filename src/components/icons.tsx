const PATHS = {
  "Makan & Minum": "M7 3v7m-2-7v4a2 2 0 0 0 4 0V3M7 10v11M17 21V3c-2 1-3 3.5-3 6v4h3",
  Transportasi: "M6 17V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v11M6 11h12M8 17v2M16 17v2M5 17h14M9 14h.01M15 14h.01",
  Belanja: "M6 8h12l-1 12H7L6 8zM9 8a3 3 0 0 1 6 0",
  "Tempat Tinggal": "M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z",
  Tagihan: "M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6",
  Cicilan: "M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18M7 15h3",
  Langganan: "M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4",
  Hiburan: "M3 9a3 3 0 0 0 0 6v3h18v-3a3 3 0 0 1 0-6V6H3zM13 6v12",
  Kesehatan: "M12 20s-7-4.4-7-9.6A4 4 0 0 1 12 8a4 4 0 0 1 7 2.4c0 5.2-7 9.6-7 9.6z",
  Pendidikan: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19a2 2 0 0 1 2-2h13",
  "Transfer Keluar": "M7 17 17 7M9 7h8v8",
  Investasi: "M3 17l6-6 4 4 8-8M15 7h6v6",
  Lainnya: "M5 12h.01M12 12h.01M19 12h.01",
  Gaji: "M3 7a2 2 0 0 1 2-2h12v4M3 7v10a2 2 0 0 0 2 2h14V9H5a2 2 0 0 1-2-2zM16 14h.01",
  "Pemasukan Lain": "M17 7 7 17M15 17H7V9",
  "Pindah Dana": "M4 8h15l-3-3M20 16H5l3 3",
  chevron: "M9 6l6 6-6 6",
  back: "M15 6l-6 6 6 6",
  send: "M5 12h14M13 6l6 6-6 6",
  plus: "M12 5v14M5 12h14",
  calendar: "M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 2v4M16 2v4",
  bank: "M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18",
  phone: "M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2",
  repeat: "M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4",
  check: "M5 12.5l4.5 4.5L19 7.5",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  close: "M6 6l12 12M18 6 6 18",
  gauge: "M4 16a8 8 0 1 1 16 0M12 16l3.5-4.5M12 16h.01",
  camera: "M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  download: "M12 4v11M7 10l5 5 5-5M5 20h14",
  bell: "M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16zM10 20a2 2 0 0 0 4 0",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "h-[18px] w-[18px]" }: { name: string; className?: string }) {
  const d = PATHS[name as IconName] ?? PATHS.Lainnya;
  const dots = name === "Lainnya";
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={dots ? 3 : 1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

/** Category glyph in a soft round tile, used as the leading element of list rows. */
export function CategoryBadge({ name, size = "h-9 w-9" }: { name: string; size?: string }) {
  return (
    <span className={`flex ${size} shrink-0 items-center justify-center rounded-full bg-soft text-muted`}>
      <Icon name={name} />
    </span>
  );
}
