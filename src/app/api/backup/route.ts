import { connection } from "next/server";
import { cookies } from "next/headers";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";
import { readBackup } from "@/lib/backup";

/** Downloads one backup file. `?name=backups/budgetinc-YYYY-MM-DD.json` */
export async function GET(request: Request) {
  await connection();
  if (!isValidSession((await cookies()).get(SESSION_COOKIE)?.value)) {
    return new Response("Unauthorized", { status: 401 });
  }
  const name = new URL(request.url).searchParams.get("name") ?? "";
  const file = await readBackup(name);
  if (!file || !file.stream) return new Response("Not found", { status: 404 });
  return new Response(file.stream, {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="${name.split("/").pop()}"`,
      "Cache-Control": "no-store",
    },
  });
}
