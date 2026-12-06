import { connection } from "next/server";
import { bearerToken, safeEqual } from "@/lib/auth";
import { sendDailyReminders, sendEveningReminder } from "@/lib/reminders";
import { wibParts } from "@/lib/time";
import { loadCalendar } from "@/lib/calendar";

// Vercel Cron calls this morning and evening WIB with Authorization: Bearer <CRON_SECRET>
export async function GET(request: Request) {
  await connection();
  const token = bearerToken(request);
  const expected = process.env.CRON_SECRET;
  if (!expected || expected.length < 32 || !safeEqual(token, expected)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  await loadCalendar();
  const now = new Date();
  await (wibParts(now).hour >= 15 ? sendEveningReminder(now) : sendDailyReminders(now));
  return Response.json({ ok: true });
}
