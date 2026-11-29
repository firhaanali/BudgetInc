import "server-only";
import { del, get, list, put } from "@vercel/blob";
import { sql } from "./db";

const TABLES = ["settings", "accounts", "recurring", "transactions", "category_budgets", "wishlist", "merchant_rules"] as const;
const KEEP = 8;

/** Weekly JSON snapshot of all user data to the private Blob store; keeps the latest few. */
export async function backupDatabase(now = new Date()) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return null;
  const data: Record<string, unknown[]> = {};
  for (const t of TABLES) data[t] = [...(await sql`select * from ${sql(t)}`)];
  const name = `backups/budgetinc-${now.toISOString().slice(0, 10)}.json`;
  await put(name, JSON.stringify({ createdAt: now, data }), { access: "private", contentType: "application/json", allowOverwrite: true });
  const { blobs } = await list({ prefix: "backups/" });
  const old = blobs.sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime()).slice(KEEP);
  if (old.length) await del(old.map((b) => b.url));
  return name;
}

const NAME = /^backups\/budgetinc-\d{4}-\d{2}-\d{2}\.json$/;

export async function listBackups() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return [];
  const { blobs } = await list({ prefix: "backups/" });
  return blobs
    .filter((b) => NAME.test(b.pathname))
    .sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime())
    .map((b) => ({ pathname: b.pathname, size: b.size, uploadedAt: b.uploadedAt }));
}

/** Opens one backup for download; only names produced by `backupDatabase` are accepted. */
export async function readBackup(pathname: string) {
  if (!NAME.test(pathname)) return null;
  return get(pathname, { access: "private", useCache: false });
}
