import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { SESSION_COOKIE, isValidSession } from "./auth";
import { loadCalendar } from "./calendar";

export async function requireSession() {
  const store = await cookies();
  if (!isValidSession(store.get(SESSION_COOKIE)?.value)) throw new Error("Unauthorized");
  await loadCalendar();
}

// Private pages never rely on the proxy alone. This also makes the render dynamic
export async function requirePageSession() {
  const store = await cookies();
  if (!isValidSession(store.get(SESSION_COOKIE)?.value)) redirect("/locked");
  // Cookies alone can still be prerendered. This forces a request time render so new Date() is allowed
  await connection();
  await loadCalendar();
}
