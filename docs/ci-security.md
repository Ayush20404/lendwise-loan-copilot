# CI and security baseline

## Continuous integration

The GitHub Actions workflow at `.github/workflows/ci.yml` runs on pushes and pull requests. It uses Node.js 22, installs exact versions from `package-lock.json`, builds the API and web app, and validates the Compose file. The workflow has read-only repository permissions and cancels older runs for the same branch.

The same build and Compose commands passed locally. GitHub will execute the workflow after this project is connected to a remote repository and pushed; no remote is currently configured in this workspace.

Run the same build locally from the project root:

```powershell
npm ci
npm run build
docker compose config --quiet
```

The repository does not have an automated unit or integration test suite yet, so CI currently validates dependency installation, compilation/production bundling, and Compose configuration. It does not run the local-model evaluation: that depends on a reachable Ollama service and is too slow and hardware-specific for a standard hosted CI runner.

## Security work still required

- The API now applies an in-memory per-IP limit of 120 requests/minute globally, with stricter limits of 5/minute for agent and policy runs and 10/minute for upload and extraction. Health routes are exempt so Docker monitoring remains reliable. A 429 response includes retry/rate-limit headers.
- The in-memory limiter is per API process. It resets on restart and is not shared between replicas; a production multi-instance deployment needs a shared store. Requests proxied by the web service also share the proxy's observed IP until authenticated identity-aware limits are designed.
- The local reviewer/auditor session and API role checks are implemented under [ADR 0002](./decisions/0002-authentication-boundary.md). OIDC login is implemented, but the Auth0 tenant, MFA policy, account lifecycle, and production identity setup remain provider-admin work.
- Baseline security headers are applied at the Next.js and API boundaries. HSTS is only enabled when `AUTH_COOKIE_SECURE=true`, which should be used behind HTTPS. A restrictive Content Security Policy remains to be designed with a nonce strategy for Next.js scripts.
- Provider-neutral OIDC Authorization Code + PKCE support is implemented in the web BFF. Auth0 is the selected provider, but activation still needs a tenant/client, registered hosted callback URLs, a server-side client secret, and a configured role claim. Keep local mode on `AUTH_MODE=demo`; OIDC mode fails closed when role claims do not map to the reviewer/auditor allowlist.
- CI now builds both production Docker images in addition to compiling the workspaces and validating Compose configuration. It still cannot execute the local Ollama evaluation without a hosted model runner and synthetic database setup.
- A manual `workflow_dispatch` Azure deployment workflow is available behind GitHub's `production` environment and uses Azure federated OIDC login. It builds commit-tagged API/web images in ACR and updates pre-created Container Apps. It does not provision resources and has not run because no Azure subscription or GitHub remote is configured.
- Azure Blob support uses the API's managed identity when `AZURE_STORAGE_BLOB_URL` is configured; the identity must receive Blob Data Contributor access on the private container. Local demo storage remains the Docker upload volume.
- Database migrations use a PostgreSQL advisory lock so concurrent API replicas do not try to apply the same migration at once. Synthetic seed cases are skipped when `NODE_ENV=production` or `AUTH_MODE=oidc`.
- Review upload storage, malware scanning, retention, and access controls before handling real files.
- Replace local demo secrets and database credentials with managed secrets before deployment.
- The local operations runbook includes PostgreSQL backup and restore commands. Database dumps do not contain the separate upload volume.
- Add automated tests and run dependency/security review as those controls are introduced.

Use synthetic records and keep the local demo off public networks. The repository's deployment workflow is a prepared path, not evidence of a hosted production system.
