import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "bi_session";

export function sessionToken() {
  return createHmac("sha256", process.env.SESSION_SECRET ?? "")
    .update(`session:${process.env.APP_PASSCODE ?? ""}`)
    .digest("hex");
}

export function safeEqual(a: string | undefined | null, b: string | undefined | null) {
  if (!a || !b) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function isValidSession(cookieValue: string | undefined) {
  return Boolean(process.env.SESSION_SECRET) && safeEqual(cookieValue, sessionToken());
}
