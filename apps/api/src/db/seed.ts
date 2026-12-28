import "dotenv/config";
import { pool } from "./pool.js";

if ((process.env.AUTH_MODE ?? "demo") !== "demo" ||
    (process.env.NODE_ENV === "production" && process.env.LOCAL_DEMO_SEED !== "true")) {
  console.info("Skipping synthetic demo seed outside local demo mode.");
  await pool.end();
  process.exit(0);
}

const demoCases = [
  ["LC-2026-001", "Northstar Components Ltd", 4_800_000, "needs_review", "2026-12-23T10:42:00.000Z"],
  ["LC-2026-002", "Mira Foods & Supply", 2_250_000, "documents_missing", "2026-12-22T14:18:00.000Z"],
  ["LC-2026-003", "Aster Medical Devices", 7_500_000, "in_progress", "2026-12-20T09:05:00.000Z"],
  ["LC-2026-004", "Bluepeak Packaging Works", 3_100_000, "needs_review", "2026-12-19T16:30:00.000Z"]
] as const;

try {
  for (const [id, businessName, amount, status, updatedAt] of demoCases) {
    await pool.query(
      `INSERT INTO loan_cases (id, business_name, requested_amount_inr, status, updated_at)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO NOTHING`,
      [id, businessName, amount, status, updatedAt]
    );
  }
  console.info(`Seeded ${demoCases.length} synthetic loan cases (existing IDs were left unchanged).`);
} catch (error) {
  console.error("Database seed failed", error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
