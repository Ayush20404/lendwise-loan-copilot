# Local operations runbook

## Start and inspect

Create `.env` from `.env.example` once, set unique demo passwords and a random session secret, then start the stack:

```powershell
docker compose up --build -d
docker compose ps
docker compose logs --tail=100 api web
```

The API waits for PostgreSQL readiness. `GET /health` checks API liveness; `GET /health/ready` also checks the database. The web container probes the public `/login` page because dashboard routes require a session.

Keep `AUTH_MODE=demo` for local laptop work. Production OIDC mode uses Auth0 and requires `AUTH_MODE=oidc`, `AUTH_COOKIE_SECURE=true`, `APP_BASE_URL`, `OIDC_ISSUER_URL`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_REDIRECT_URI`, `OIDC_LOGOUT_REDIRECT_URI`, a 32-byte `OIDC_STATE_SECRET`, and exact values for the provider role claim and reviewer/auditor roles. The API and web service also need the same `AUTH_SESSION_SECRET` so the API can validate sessions minted after OIDC. Store all production secrets in the hosting provider’s secret manager rather than a deployed `.env` file.

For cloud document storage, set `AZURE_STORAGE_BLOB_URL` to the HTTPS Blob service endpoint and `AZURE_STORAGE_CONTAINER` to the private container. The API uses `DefaultAzureCredential`; in Azure, assign its managed identity `Storage Blob Data Contributor` on that container. Leave the URL blank for local volume storage. See [hosted deployment prerequisites](./azure-deployment.md).

The container image includes Tesseract and Poppler. OCR runs synchronously with a 10-page per-document and per-operation timeout bound; local non-container development needs those system tools installed separately. Search and policy readiness can use OCR text, but recognized values must be verified against the source page.

For Auth0, register the app as a Regular Web Application. Add the exact hosted callback to Allowed Callback URLs and the exact post-logout URL to Allowed Logout URLs. Add an Auth0 Action that sets the configured namespaced role claim to an array containing `reviewer` or `auditor`; assign users through Auth0 roles. The configured issuer must be the tenant’s HTTPS issuer URL.

If the development servers occupy ports 3000 and 4000, choose loopback host ports:

```powershell
$env:API_HOST_PORT = "4001"
$env:WEB_HOST_PORT = "3002"
docker compose up --build -d
```

Open `http://localhost:3002/login`. Keep the local Ollama service running for assistant requests. Database-backed case review, documents, and sessions still work if Ollama is unavailable.

## Back up PostgreSQL

With the Compose PostgreSQL service running:

```powershell
npm run db:backup
```

This writes a PostgreSQL custom-format dump under `backups/`. The directory is ignored by Git because dumps can contain sensitive records. This demo should contain synthetic data only. The dump does not include the separate upload volume; copy that volume separately for a complete recovery point.

## Restore PostgreSQL

Restore replaces current local database contents. Stop API and web first, then provide the dump path and explicit confirmation flag:

```powershell
docker compose stop api web
npm run db:restore -- .\backups\loan-copilot-YYYY-MM-DDTHH-MM-SS-000Z.dump --confirm
docker compose start api web
docker compose ps
```

Use the actual filename written by the backup command. The restore command refuses to run without `--confirm`, checks that the file exists, and uses `pg_restore --exit-on-error`. Keep a second known-good backup before restoring over useful local data.

## Troubleshooting

- **API unhealthy:** check `docker compose logs --tail=100 api`; confirm `.env` has all `AUTH_*` and `DEMO_*` variables and PostgreSQL is healthy.
- **Web unhealthy:** check the `web` logs and open `/login`; a signed-out dashboard redirect is expected, but the login page should return successfully.
- **Assistant unavailable:** confirm `ollama list` includes the configured model and that `OLLAMA_BASE_URL` is reachable from the API container (`host.docker.internal` by default on Docker Desktop).
- **Auth0 sign-in unavailable:** keep `AUTH_MODE=demo` until the issuer, client, callback/logout URLs, role claim, and secrets are configured; callback and logout URLs must exactly match the Auth0 allowlists.
- **Port occupied:** choose different `API_HOST_PORT` / `WEB_HOST_PORT` values. Compose binds published ports to loopback.
- **Reset local demo data:** `docker compose down --volumes` deletes the PostgreSQL and upload volumes. This is destructive; use a backup first if any data matters.

## Security boundary

The project emits baseline browser/API security headers and uses local signed sessions. Do not publish the local Compose ports to an untrusted network. Before a hosted deployment, add managed identity and secrets, TLS at a trusted ingress, shared rate-limit storage, tenant isolation, structured monitoring, dependency review, upload malware scanning, retention controls, and incident procedures.
