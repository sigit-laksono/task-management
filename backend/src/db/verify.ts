import { runMigrations } from "./migrate.js";
import { closePool, query } from "./pool.js";

async function main() {
  try {
    const applied = await runMigrations();
    if (applied.length > 0) {
      console.log(`Applied migrations: ${applied.join(", ")}`);
    } else {
      console.log("Database schema is already up to date.");
    }

    const tables = await query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public'
       ORDER BY table_name ASC`
    );

    const enums = await query<{ typname: string }>(
      `SELECT typname
       FROM pg_type t
       JOIN pg_namespace n ON n.oid = t.typnamespace
       WHERE n.nspname = 'public' AND t.typtype = 'e'
       ORDER BY typname ASC`
    );

    console.log("Tables:", tables.rows.map((r) => r.table_name).join(", "));
    console.log("Enums:", enums.rows.map((r) => r.typname).join(", "));
  } finally {
    await closePool();
  }
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
