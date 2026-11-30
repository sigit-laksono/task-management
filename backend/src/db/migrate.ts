import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getPool, withTransaction } from "./pool.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.join(__dirname, "migrations");

/**
 * Runs unapplied SQL migrations sequentially and idempotently inside transactions.
 */
export async function runMigrations(): Promise<string[]> {
  const pool = getPool();

  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const appliedRes = await pool.query<{ filename: string }>(
    "SELECT filename FROM schema_migrations ORDER BY filename ASC"
  );
  const applied = new Set(appliedRes.rows.map((r) => r.filename));

  const entries = await fs.readdir(MIGRATIONS_DIR);
  const sqlFiles = entries.filter((f) => f.endsWith(".sql")).sort();

  const newlyApplied: string[] = [];

  for (const filename of sqlFiles) {
    if (applied.has(filename)) continue;

    const sql = await fs.readFile(path.join(MIGRATIONS_DIR, filename), "utf8");
    await withTransaction(async (client) => {
      await client.query(sql);
      await client.query(
        "INSERT INTO schema_migrations (filename) VALUES ($1)",
        [filename]
      );
    });

    newlyApplied.push(filename);
  }

  return newlyApplied;
}
