import { connection } from "next/server";
import { safeEqual } from "@/lib/auth";
import { getWishlist } from "@/lib/wishlist";
import { getNeedsReview } from "@/lib/data";

/**
 * Read-only money summary for the home screen widget (Scriptable).
 * Header: Authorization: Bearer <INGEST_TOKEN>
 */
export async function GET(request: Request) {
  await connection();
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!safeEqual(token, process.env.INGEST_TOKEN)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const [w, review] = await Promise.all([getWishlist(now), getNeedsReview()]);
  const { start, end } = w.period;

  return Response.json({
    balance: w.money,
    spendable: w.spendable,
    nextPayday: w.nextPayday,
    progress: Math.min(1, Math.max(0, (now.getTime() - start.getTime()) / (end.getTime() - start.getTime()))),
    accounts: w.accounts,
    bills: w.bills.map((b) => ({ account: b.account, amount: b.amount, due: b.due })),
    review: review.length,
    updatedAt: now,
  });
}
