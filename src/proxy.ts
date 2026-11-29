import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";

export function proxy(request: NextRequest) {
  if (!isValidSession(request.cookies.get(SESSION_COOKIE)?.value)) {
    return NextResponse.redirect(new URL("/locked", request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Only these exact paths are public: the unlock pages, token-protected APIs, the launch screen and the icon files.
  matcher: [
    "/((?!(?:locked|open|api/ingest|api/summary|api/cron/reminders|sw\\.js|offline\\.html|splash/\\d+x\\d+\\.png|manifest\\.webmanifest|favicon\\.ico|favicon-32\\.png|icon-192\\.png|icon-512\\.png|apple-touch-icon\\.png)$|_next/).*)",
  ],
};
