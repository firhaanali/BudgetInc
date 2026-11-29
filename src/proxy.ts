import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";

export function proxy(request: NextRequest) {
  if (!isValidSession(request.cookies.get(SESSION_COOKIE)?.value)) {
    return NextResponse.redirect(new URL("/locked", request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Static files (anything with an extension) and the launch screen stay public so iOS can fetch them without a session.
  matcher: ["/((?!locked|open|api/ingest|api/summary|splash|_next/|.*\\..*).*)"],
};
