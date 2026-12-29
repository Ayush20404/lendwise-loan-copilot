# CI and security baseline

## Continuous integration

The GitHub Actions workflow at `.github/workflows/ci.yml` runs on pushes and pull requests. It uses Node.js 22, installs exact versions from `package-lock.json`, builds the API and web app, and validates the Compose file. The workflow has read-only repository permissions and cancels older runs for the same branch.

The same build and Compose commands passed locally and in [GitHub Actions](https://github.com/Ayush20404/lendwise-loan-copilot/actions). The public release check is documented in the [deployment guide](azure-deployment.md).

Run the same build locally from the project root:

```powershell
npm ci
npm run build
docker compose config --quiet
```

CI runs `node scripts/portfolio-check.mjs` after the build. A temporary PostgreSQL container exercises the API, a real PDF, read-only case tools, the model fallback, telemetry and a restore. CI uses a local HTTP test double for invalid model output. The real Qwen check is opt-in on the developer machine. CI also runs `npm audit --omit=dev --audit-level=high` and six simulated release and recovery checks.

## Controls and limitations

- The API now applies an in-memory per-IP limit of 120 requests/minute globally, with stricter limits of 5/minute for agent and policy runs and 10/minute for upload and extraction. Health routes are exempt so Docker monitoring remains reliable. A 429 response includes retry/rate-limit headers.
- The in-memory limiter is per API process. It resets on restart and is not shared between replicas; a production multi-instance deployment needs a shared store. Requests proxied by the web service also share the proxy's observed IP until authenticated identity-aware limits are designed.
- The reviewer and auditor roles are described in [ADR 0002](./decisions/0002-authentication-boundary.md). Hosted Auth0 login has been exercised. Account lifecycle and MFA policy remain tenant administration tasks.
- Baseline security headers are applied at the Next.js and API boundaries. HSTS is only enabled when `AUTH_COOKIE_SECURE=true`, which should be used behind HTTPS. The web CSP restricts embedding, forms, objects and network origins. Inline scripts and styles remain enabled for Next.js. A per-request nonce would further reduce exposure.
- Auth0 uses Authorization Code + PKCE and exact HTTPS callback URLs. Its Post Login Action and the app both require exactly one allowed application role. Local demo accounts are disabled on the hosted site.
- CI now builds both production Docker images in addition to compiling the workspaces and validating Compose configuration. It still cannot execute the local Ollama evaluation without a hosted model runner and synthetic database setup.
- The manual release workflow publishes commit-tagged Linux images to GHCR. The separate deployment job targets the existing F1 site and requires Azure federation. It checks the subscription spending limit before attempting an update.
- Azure Blob support uses the API's managed identity when `AZURE_STORAGE_BLOB_URL` is configured; the identity must receive Blob Data Contributor access on the private container. Local demo storage remains the Docker upload volume.
- Database migrations use a PostgreSQL advisory lock so concurrent API replicas do not try to apply the same migration at once. Synthetic seed cases are skipped when `NODE_ENV=production` or `AUTH_MODE=oidc`.
- Review upload storage, malware scanning, retention, and access controls before handling real files.
- The hosted site uses independent private settings. Never copy local credentials into a release.
- The local operations runbook includes PostgreSQL backup and restore commands. Database dumps do not contain the separate upload volume.
- Extend the suite with each change to permissions or document handling. Keep runtime dependencies under review.

Use synthetic records and keep the local demo off public networks. Free hosting carries resource limits and offers no production availability guarantee.
