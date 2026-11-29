import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";

export function proxy(request: NextRequest) {
  if (!isValidSession(request.cookies.get(SESSION_COOKIE)?.value)) {
    return NextResponse.redirect(new URL("/locked", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!locked|open|api/ingest|api/summary|_next/|manifest.webmanifest|icon|apple-icon|favicon.ico).*)"],
};
