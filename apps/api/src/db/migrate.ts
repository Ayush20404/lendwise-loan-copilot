import "dotenv/config";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { pool } from "./pool.js";

const migrationsDirectory = fileURLToPath(new URL("../../migrations/", import.meta.url));

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock(hashtext('loan_copilot_schema_migrations'))");
    await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

    const migrationNames = (await readdir(migrationsDirectory))
      .filter((name) => name.endsWith(".sql"))
      .sort();

    for (const name of migrationNames) {
      const alreadyApplied = await client.query(
        "SELECT 1 FROM schema_migrations WHERE name = $1",
        [name]
      );
      if (alreadyApplied.rowCount) {
        console.info(`Skipping applied migration: ${name}`);
        continue;
      }

      const sql = await readFile(new URL(`../../migrations/${name}`, import.meta.url), "utf8");
      await client.query("BEGIN");
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
      await client.query("COMMIT");
      console.info(`Applied migration: ${name}`);
    }
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch { /* no transaction is active */ }
    throw error;
  } finally {
    try { await client.query("SELECT pg_advisory_unlock(hashtext('loan_copilot_schema_migrations'))"); } catch { /* connection may be broken */ }
    client.release();
  }
}

try {
  await migrate();
} catch (error) {
  console.error("Database migration failed", error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
