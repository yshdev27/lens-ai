import { Pool } from "pg";
import { readFileSync } from "node:fs";
export type Database = {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>;
};
export function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) throw Error("Set DATABASE_URL");
  const parsed = new URL(url);
  if ([...parsed.searchParams.keys()].some((k) => k.startsWith("ssl")))
    throw Error("Remove SSL parameters. TLS is configured by the application.");
  const ca = process.env.SUPABASE_CA_CERT?.replaceAll("\\n", "\n");
  return new Pool({
    connectionString: url,
    ssl: { rejectUnauthorized: true, ca },
    max: 5,
    connectionTimeoutMillis: 10000,
  });
}
if (import.meta.main) {
  const db = connect();
  try {
    await db.query(
      "BEGIN;\n" +
        readFileSync(new URL("./schema.sql", import.meta.url), "utf8") +
        "\nCOMMIT;",
    );
  } finally {
    await db.end();
  }
}
