import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "bi_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 365;

export function sessionToken() {
  return createHmac("sha256", process.env.SESSION_SECRET ?? "")
    .update(`session:${process.env.ACCESS_KEY ?? ""}`)
    .digest("hex");
}

export function safeEqual(a: string | undefined | null, b: string | undefined | null) {
  if (!a || !b) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function isValidAccessKey(key: string | undefined | null) {
  return Boolean(process.env.SESSION_SECRET) && safeEqual(key?.trim(), process.env.ACCESS_KEY);
}

export function isValidSession(cookieValue: string | undefined) {
  return Boolean(process.env.SESSION_SECRET && process.env.ACCESS_KEY) && safeEqual(cookieValue, sessionToken());
}

export const sessionCookie = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_MAX_AGE,
};
