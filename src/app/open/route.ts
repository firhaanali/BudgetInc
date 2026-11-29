import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, isValidAccessKey, sessionCookie, sessionToken } from "@/lib/auth";

/** Secret access link: /open?k=<ACCESS_KEY> sets the session cookie once per device. */
export function GET(request: NextRequest) {
  if (!isValidAccessKey(request.nextUrl.searchParams.get("k"))) {
    return NextResponse.redirect(new URL("/locked", request.url));
  }
  const res = NextResponse.redirect(new URL("/", request.url));
  res.cookies.set(SESSION_COOKIE, sessionToken(), sessionCookie);
  return res;
}
