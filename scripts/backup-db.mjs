import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { pipeline } from "node:stream/promises";

const outputDirectory = resolve("backups");
await mkdir(outputDirectory, { recursive: true });
const timestamp = new Date().toISOString().replaceAll(":", "-").replaceAll(".", "-");
const outputPath = resolve(outputDirectory, `loan-copilot-${timestamp}.dump`);
const dump = spawn("docker", [
  "compose", "exec", "-T", "postgres", "pg_dump", "--format=custom",
  "--username=loan_copilot", "--dbname=loan_copilot"
], { stdio: ["ignore", "pipe", "inherit"] });
const exitCodePromise = new Promise((resolveExit, reject) => {
  dump.once("error", reject);
  dump.once("close", resolveExit);
});

try {
  await pipeline(dump.stdout, createWriteStream(outputPath, { flags: "wx" }));
  const exitCode = await exitCodePromise;
  if (exitCode !== 0) throw new Error(`pg_dump exited with code ${exitCode}.`);
  console.info(`Database backup written to ${outputPath}`);
} catch (error) {
  dump.kill();
  console.error(error instanceof Error ? error.message : "Database backup failed.");
  process.exitCode = 1;
}
