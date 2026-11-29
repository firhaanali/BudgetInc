import { connection } from "next/server";
import { safeEqual } from "@/lib/auth";
import { sendDailyReminders } from "@/lib/reminders";

// Called once a day by Vercel Cron (see vercel.json), which sends `Authorization: Bearer <CRON_SECRET>`.
export async function GET(request: Request) {
  await connection();
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const expected = process.env.CRON_SECRET;
  if (!expected || expected.length < 32 || !safeEqual(token, expected)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  await sendDailyReminders();
  return Response.json({ ok: true });
}
