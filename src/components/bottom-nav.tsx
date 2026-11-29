"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", match: ["/"], label: "Beranda", icon: "M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" },
  { href: "/transactions", match: ["/transactions", "/analisis"], label: "Riwayat", icon: "M5 7h14M5 12h14M5 17h9" },
  { href: "/rencana", match: ["/rencana"], label: "Rencana", icon: "M6 20V4.5M6 5h11l-2.5 4L17 13H6" },
  { href: "/atur", match: ["/atur"], label: "Atur", icon: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4" },
];

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto flex max-w-md">
        {ITEMS.map((item) => {
          const active = item.href === "/" ? pathname === "/" : item.match.some((m) => pathname.startsWith(m));
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                className={`flex flex-col items-center gap-1 py-2 text-[11px] transition-colors ${active ? "text-ink" : "text-muted"}`}
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
                  <path d={item.icon} />
                </svg>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
