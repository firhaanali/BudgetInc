import "server-only";
import postgres from "postgres";

const globalForDb = globalThis as unknown as { sql?: postgres.Sql };

// Rupiah amounts fit safely in a JS number, so parse int8 as number instead of string.
const int8AsNumber = {
  to: 20,
  from: [20],
  serialize: (x: number) => String(x),
  parse: (x: string) => Number(x),
};

export const sql =
  globalForDb.sql ??
  postgres(process.env.DATABASE_URL!, {
    max: 5,
    idle_timeout: 20,
    types: { int8: int8AsNumber },
  });

if (process.env.NODE_ENV !== "production") globalForDb.sql = sql;
