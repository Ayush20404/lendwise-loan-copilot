import { createReadStream } from "node:fs";
import { access } from "node:fs/promises";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { pipeline } from "node:stream/promises";

const argumentsList = process.argv.slice(2);
const confirmIndex = argumentsList.indexOf("--confirm");
const backupArgument = argumentsList.find((argument) => argument !== "--confirm");
if (!backupArgument || confirmIndex < 0) {
  console.error("Usage: npm run db:restore -- <backup.dump> --confirm");
  console.error("This replaces current local database contents. Back up first and stop the API and web containers.");
  process.exit(2);
}

const backupPath = resolve(backupArgument);
try {
  await access(backupPath);
} catch {
  console.error(`Backup file not found: ${backupPath}`);
  process.exit(2);
}

const restore = spawn("docker", [
  "compose", "exec", "-T", "postgres", "pg_restore", "--clean", "--if-exists",
  "--no-owner", "--no-acl", "--exit-on-error", "--username=loan_copilot", "--dbname=loan_copilot"
], { stdio: ["pipe", "inherit", "inherit"] });
const exitCodePromise = new Promise((resolveExit, reject) => {
  restore.once("error", reject);
  restore.once("close", resolveExit);
});

try {
  await pipeline(createReadStream(backupPath), restore.stdin);
  const exitCode = await exitCodePromise;
  if (exitCode !== 0) throw new Error(`pg_restore exited with code ${exitCode}.`);
  console.info("Database restore completed. Start the API and web containers again.");
} catch (error) {
  restore.kill();
  console.error(error instanceof Error ? error.message : "Database restore failed.");
  process.exitCode = 1;
}
