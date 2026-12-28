import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import pg from "pg";

dotenv.config({ path: fileURLToPath(new URL("../../../../.env", import.meta.url)) });

const { Pool } = pg;

export const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ??
    "postgres://loan_copilot:loan_copilot_dev@127.0.0.1:5432/loan_copilot",
  max: process.env.DOCUMENT_STORAGE === "postgres" ? 3 : 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 15_000
});

pool.on("error", (error) => {
  console.error("Unexpected idle PostgreSQL client error", error);
});
