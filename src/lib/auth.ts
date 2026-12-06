import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "bi_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 365;

export function sessionToken() {
  return createHmac("sha256", process.env.SESSION_SECRET ?? "")
    .update(`session:${process.env.ACCESS_KEY ?? ""}`)
    .digest("hex");
}

export const bearerToken = (request: Request) => request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");

export function safeEqual(a: string | undefined | null, b: string | undefined | null) {
  if (!a || !b) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

// A short key could be guessed by repeated attempts, so refuse to run with one
const configured = () => (process.env.ACCESS_KEY?.length ?? 0) >= 32 && Boolean(process.env.SESSION_SECRET);

export function isValidAccessKey(key: string | undefined | null) {
  return configured() && safeEqual(key?.trim(), process.env.ACCESS_KEY);
}

export function isValidSession(cookieValue: string | undefined) {
  return configured() && safeEqual(cookieValue, sessionToken());
}

export const sessionCookie = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_MAX_AGE,
};
