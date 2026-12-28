import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";

function required(name) {
  const value = process.env[name]?.trim();
  if (!value || value.startsWith("replace-with-")) throw new Error("Missing " + name);
  return value;
}

const base = new URL(required("APP_BASE_URL"));
const issuer = new URL(required("OIDC_ISSUER_URL"));
const database = new URL(required("DATABASE_URL"));
if ([base, issuer].some(url => url.protocol !== "https:" || url.href !== url.origin + "/")) {
  throw new Error("Use HTTPS origins for the app and Auth0 issuer.");
}
if (!["postgres:", "postgresql:"].includes(database.protocol) ||
    database.searchParams.get("sslmode") !== "verify-full" || database.hostname.includes("-pooler.")) {
  throw new Error("Use a direct PostgreSQL URL with sslmode=verify-full for session locks.");
}
const common = {
  PATH: process.env.PATH, NODE_ENV: "production", AUTH_MODE: "oidc",
  AUTH_COOKIE_SECURE: "true", AUTH_SESSION_SECRET: required("AUTH_SESSION_SECRET")
};
const state = required("OIDC_STATE_SECRET");
if (state === common.AUTH_SESSION_SECRET || [state, common.AUTH_SESSION_SECRET].some(s => Buffer.byteLength(s) < 32)) {
  throw new Error("Two independent random secrets of at least 32 bytes are required.");
}
const apiEnvironment = {
  ...common, HOST: "127.0.0.1", PORT: "4000", DATABASE_URL: database.href,
  UPLOAD_DIR: "/tmp/loan-uploads", DOCUMENT_STORAGE: "postgres",
  AGENT_MODE: "tools", OMP_THREAD_LIMIT: "1"
};
const webEnvironment = {
  RELEASE_REVISION: process.env.RELEASE_REVISION || "local",
  ...common, NEXT_TELEMETRY_DISABLED: "1", LOAN_API_BASE_URL: "http://127.0.0.1:4000",
  APP_BASE_URL: base.origin, OIDC_ISSUER_URL: issuer.href,
  OIDC_CLIENT_ID: required("OIDC_CLIENT_ID"), OIDC_CLIENT_SECRET: required("OIDC_CLIENT_SECRET"),
  OIDC_REDIRECT_URI: base.origin + "/api/auth/oidc/callback",
  OIDC_LOGOUT_REDIRECT_URI: base.origin + "/login", OIDC_STATE_SECRET: state,
  OIDC_ROLE_CLAIM: "https://loan-copilot.example.com/roles",
  OIDC_REVIEWER_ROLE: "reviewer", OIDC_AUDITOR_ROLE: "auditor"
};

const children = new Set();
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill("SIGTERM");
  setTimeout(() => { for (const child of children) child.kill("SIGKILL"); }, 5000).unref();
}
process.on("SIGTERM", () => stop(0));
process.on("SIGINT", () => stop(0));
function start(args, env, service = true) {
  const child = spawn(process.execPath, args, { env, stdio: "inherit" });
  children.add(child);
  child.once("exit", () => {
    children.delete(child);
    if (service) stop(1);
  });
  return child;
}
const migration = start(["apps/api/dist/db/migrate.js"], apiEnvironment, false);
const [status] = await once(migration, "exit");
if (status !== 0) stop(1);
if (!stopping) {
  start(["apps/api/dist/server.js"], apiEnvironment);
  for (let i = 0; !stopping && i < 45; i++) {
    const ready = await fetch(webEnvironment.LOAN_API_BASE_URL + "/health/ready", {
      signal: AbortSignal.timeout(3000)
    }).catch(() => null);
    if (ready?.ok && !stopping) {
      start(["node_modules/next/dist/bin/next", "start", "apps/web", "-H", "0.0.0.0", "-p", process.env.PORT || "8080"], webEnvironment);
      break;
    }
    if (i === 44) stop(1);
    await delay(1000);
  }
}
