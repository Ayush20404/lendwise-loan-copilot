# Archived design for metered Azure services

This historical design can incur charges. Its workflow is disabled and kept as an example. Use [the current free deployment guide](azure-deployment.md) for the student project.

## Target layout

- Azure Container Apps: separate API and Next.js web containers, HTTPS ingress only on the web app.
- Azure Database for PostgreSQL Flexible Server: private network access from the API environment, TLS required.
- Azure Blob Storage: private document container; the API uses its Container App managed identity and the `Storage Blob Data Contributor` role.
- Azure Container Registry: stores immutable API and web images tagged with the Git commit SHA.
- Auth0: organization sign-in using OIDC; the web callback and logout URLs must match the hosted web URL exactly.
- GitHub Actions: protected `production` environment and federated Azure login. No client secret is stored in GitHub for Azure deployment.

## Provisioning checklist

1. Create an Azure subscription/resource group, Container Apps environment, PostgreSQL Flexible Server/database, storage account/container, and ACR. Restrict PostgreSQL and storage to private network paths; do not enable anonymous blob access.
2. Give the API Container App a system-assigned managed identity. Grant it database access using the selected PostgreSQL identity strategy and `Storage Blob Data Contributor` on the document container.
3. Configure ACR pull access for both Container Apps. Create the API and web apps with minimum replicas, health probes, HTTPS ingress only for web, and API ingress internal to the environment.
4. Configure API environment values: `NODE_ENV=production`, `AUTH_MODE=oidc`, `AUTH_COOKIE_SECURE=true`, `AUTH_SESSION_SECRET`, `DATABASE_URL`, `AZURE_STORAGE_BLOB_URL`, `AZURE_STORAGE_CONTAINER`, and model/agent values if an external model endpoint is configured. Store secrets as Container App secrets and reference them from environment variables.
5. Configure web environment values: `AUTH_MODE=oidc`, `AUTH_COOKIE_SECURE=true`, `APP_BASE_URL`, shared `AUTH_SESSION_SECRET`, `OIDC_ISSUER_URL`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_REDIRECT_URI`, `OIDC_LOGOUT_REDIRECT_URI`, `OIDC_ROLE_CLAIM`, role names, and a separate `OIDC_STATE_SECRET`.
6. Create an Auth0 Regular Web Application. Set its callback to `<APP_BASE_URL>/api/auth/oidc/callback`, logout allowlist to `<APP_BASE_URL>/login`, and web origin to `APP_BASE_URL`. Add a namespaced role claim through an Auth0 Action and assign only approved reviewer/auditor users.
7. In GitHub, create the `production` environment. Add repository/environment variables `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`, `AZURE_RESOURCE_GROUP`, `AZURE_CONTAINER_REGISTRY`, `AZURE_API_APP`, and `AZURE_WEB_APP`. Create a federated credential on the Azure service principal for this repository's `environment:production` subject. Restrict its Azure role to pushing to the selected ACR and updating only the two Container Apps.
8. Confirm backup retention and restore ownership for PostgreSQL and document blobs, configure centralized logs/alerts, and complete an access/security review before real data is considered.

## Deploy

After the prerequisites above are complete, use GitHub Actions → **Deploy to Azure Container Apps** → **Run workflow**. The workflow builds both images in ACR and updates the two existing Container Apps to the commit SHA. It does not provision or mutate databases, identity configuration, network rules, or secrets.

The API image runs database migrations and the seed command on startup. Migrations are protected by a PostgreSQL advisory lock, and the seed command skips all synthetic sample rows whenever `NODE_ENV=production` or `AUTH_MODE=oidc`. Review the migration rollout policy for the chosen database topology before production.

## Current boundary

The repository includes local OIDC support, Azure Blob managed-identity support, image builds, and this manual deploy workflow. No Azure subscription, Auth0 tenant/client, GitHub OIDC federation, hosted URL, production secret set, or live cloud deployment has been configured. Do not enter real customer information into the current demo.

