import assert from "node:assert/strict";

// No sign-in, credentials, personal records or valid write payloads are required.
const base = "https://lendwise-ayush20404.azurewebsites.net";
const revision = process.argv[2];
if (revision) assert.match(revision, /^[a-f0-9]{40}$/);

async function check(path, expected, options = {}) {
  const response = await fetch(base + path, {
    ...options,
    signal: AbortSignal.timeout(120_000),
    redirect: "manual"
  });
  assert.equal(response.status, expected, path + " returned HTTP " + response.status);
  console.log(options.method || "GET", path, response.status);
  return response;
}

const ready = await (await check("/api/ready", 200)).json();
assert.equal(ready.status, "ready");
assert.match(ready.release, /^[a-f0-9]{40}$/);
if (revision) assert.equal(ready.release, revision);
assert.equal((await (await check("/api/auth/config", 200)).json()).authMode, "oidc");
assert.match(await (await check("/login", 200)).text(), /href="\/demo"/);
assert.match(await (await check("/demo", 200)).text(), /From loan request to review memo/);
for (const [path, status] of [["/operations", 307], ["/", 307], ["/api/auth/oidc/callback", 303]]) {
  const target = new URL((await check(path, status)).headers.get("location"), base);
  assert.ok(target.origin === base && target.pathname === "/login");
}
const start = await check("/api/auth/oidc/start", 303);
const auth = new URL(start.headers.get("location"));
assert.ok(auth.protocol === "https:" && auth.hostname.endsWith(".auth0.com"));
assert.equal(auth.pathname, "/authorize");
assert.equal(auth.searchParams.get("redirect_uri"), base + "/api/auth/oidc/callback");
assert.equal(auth.searchParams.get("code_challenge_method"), "S256");
for (const key of ["state", "nonce", "code_challenge"]) assert.ok(auth.searchParams.get(key));
const cookie = start.headers.getSetCookie().find(c => c.startsWith("loan_copilot_oidc_transaction="));
for (const flag of ["Secure", "HttpOnly", "SameSite=Lax"]) assert.ok(cookie?.split("; ").includes(flag));
for (const [origin, status] of [[base, 401], ["https://example.invalid", 403]]) {
  await check("/api/loan-cases", status, {
    method: "POST", headers: { origin, "content-type": "application/json" }, body: "{}"
  });
}
console.log("Signed-out checks passed for", ready.release);
