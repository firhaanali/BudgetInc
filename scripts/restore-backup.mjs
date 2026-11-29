// Restores a BudgetInc backup JSON into the database at DATABASE_URL, replacing its current data.
// Usage: node --env-file=.env.local scripts/restore-backup.mjs <backup.json> --yes
import fs from "node:fs";
import postgres from "postgres";

const [file, flag] = process.argv.slice(2);
if (!file || flag !== "--yes") {
  console.error("Usage: node --env-file=<env> scripts/restore-backup.mjs <backup.json> --yes  (replaces all current data)");
  process.exit(1);
}

const { data } = JSON.parse(fs.readFileSync(file, "utf8"));
// Parents before children so foreign keys hold (transactions reference recurring).
const ORDER = ["settings", "accounts", "recurring", "transactions", "category_budgets", "wishlist", "merchant_rules"];
const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });

await sql.begin(async (tx) => {
  await tx`truncate ${tx(ORDER.slice(1).reverse())} restart identity cascade`;
  for (const table of ORDER) {
    const rows = data[table] ?? [];
    if (table === "settings") {
      if (rows[0]) await tx`update settings set ${tx(rows[0])} where id = 1`;
      continue;
    }
    for (let i = 0; i < rows.length; i += 500) await tx`insert into ${tx(table)} ${tx(rows.slice(i, i + 500))}`;
    console.log(`${table}: ${rows.length}`);
  }
  // Keep serial ids ahead of the restored rows.
  for (const table of ["accounts", "recurring", "transactions", "wishlist"]) {
    await tx.unsafe(`select setval(pg_get_serial_sequence('${table}', 'id'), coalesce((select max(id) from ${table}), 0) + 1, false)`);
  }
});
await sql.end();
console.log("Restore complete");
