# Student portfolio deployment

## Live release

The [reviewer portal](https://lendwise-ayush20404.azurewebsites.net/login) runs in Central India on Azure App Service Linux Free F1. GitHub Actions published [the first release](https://github.com/Ayush20404/lendwise-loan-copilot/commit/dbca3609a6d1e663b29ed8fcd1f08f8e7802c663) to GHCR. The initial deployment used an Azure Resource Manager template through the Azure portal. Later releases use [the manual GitHub workflow](https://github.com/Ayush20404/lendwise-loan-copilot/actions/workflows/deploy-azure.yml).

The [image build](https://github.com/Ayush20404/lendwise-loan-copilot/actions/runs/52465776434) and [federated deployment](https://github.com/Ayush20404/lendwise-loan-copilot/actions/runs/52466315949) published and verified revision `37d5960`. From the project root, check that deployment with Node.js 22 or later. Omit the revision argument to check whichever build is live.

```powershell
node scripts/verify-portfolio.mjs 37d5960b21340092f003244ecd19e6a3319708f6
```

The script checks API and database readiness, issuer discovery, the login page, redirects, PKCE and transaction cookie flags. It sends two empty case requests to verify rejection of signed-out and cross-origin writes. It never signs in. Test role access separately. Avoid scheduled polling on free plans.

For access, choose **Continue with organization sign-in** and **Continue with Google**. After a first attempt the tenant owner must verify the identity and assign exactly one role in Auth0 under **User Management → Users → Roles**. Sign in again after assignment. A tenant administrator account alone does not grant access to loan cases.

For recovery, first check Azure App Service **Overview**, quota usage and deployment logs, then the Neon compute state and Auth0 login logs. To roll back, dispatch **deploy** from `main` with the previous verified full SHA. The first fallback for `37d5960` is `dbca3609a6d1e663b29ed8fcd1f08f8e7802c663`. Repeat the check against that SHA. Rolling back the image keeps the database schema in place.

CI runs `bash scripts/test-release-f1.sh` with simulated Azure, registry, network and smoke check responses. It exercises a missing spending cap, a paid plan, a healthy release, two rollback paths and an unchanged image. It never modifies Azure.

This profile is for synthetic demonstrations. Azure [App Service Linux F1](https://azure.microsoft.com/en-us/pricing/details/app-service/linux/) has a small daily CPU quota and no uptime guarantee. Use only a verified [Azure for Students](https://azure.microsoft.com/en-in/free/students/) subscription with its spending limit on, no payment method and no paid add-ons. If F1 is unavailable, stop. Never accept an upgrade as a fallback.

## Runtime

The portfolio Docker image runs Next.js on port 8080 and Fastify on loopback port 4000. Only the web port is exposed. Startup applies migrations without loading local records. PostgreSQL holds original document bytes alongside metadata, so private uploads survive container restarts. Local Compose still uses the upload volume.

Use a dedicated [Neon Free](https://neon.com/pricing) project with a direct PostgreSQL endpoint and no billing method. Use small synthetic files and expect suspension at free limits. The hosted assistant runs case tools and quotes evidence. Keep Ollama on the local machine for model generation. Never expose its local port to the internet.

## First release

1. From the public repo's default branch, run **Publish portfolio image or deploy to Azure Free** with **publish**. Make only the portfolio GHCR package public. Use the full source commit SHA as the image tag.
2. Use a dedicated Linux F1 plan and a single HTTPS-only Web App tagged `project=loan-copilot`. Set `WEBSITES_PORT=8080`. Disable Always On and additional paid monitoring. Use the default Azure hostname.
3. In Auth0 Free, configure a Regular Web Application with client secret POST authentication. Set the origin to the exact HTTPS site origin, callback to `/api/auth/oidc/callback` and logout to `/login` on that origin. Restrict access to designated users. Add [the post-login Action](../deploy/auth0/post-login.js) with Action secret `LOAN_CLIENT_ID` equal to the public client ID. The first deployment compares the public client ID directly in the Action. Keep the client secret out of the Action. Deploy it and attach it to Login. Assign exactly one of `reviewer` and `auditor` to each authorized test user. Users without an assigned role are denied.
4. Set private app settings directly at the host. Provide `APP_BASE_URL`, `OIDC_ISSUER_URL`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `DATABASE_URL` with `sslmode=verify-full`, and independent random values of at least 32 bytes for `AUTH_SESSION_SECRET` and `OIDC_STATE_SECRET`. Never put them into the image, source control, tickets or logs.
5. Restrict the GitHub `production` environment to the exact branch `main` and no tags. Save the deployment identity client ID, Azure tenant ID and subscription ID as environment secrets `AZURE_CLIENT_ID`, `AZURE_TENANT_ID` and `AZURE_SUBSCRIPTION_ID`. The workflow fixes the student quota, site and resource group. Auth0 credentials and database access stay in Azure.
6. Run **deploy** with the full published SHA. The script checks spending limit, plan, site tag and HTTPS. It polls `/api/ready` for the revision, API, database and issuer discovery. It requests the previous GHCR image on failure when one is available. An image rollback leaves migrations in place. Keep schema changes backward compatible and retain a private backup.
7. Before sharing a login URL, confirm reviewer and auditor access, rejected unauthorized writes, logout and the synthetic case flow. Role changes can take up to an hour to affect existing sessions. Keep the deployment limited to synthetic data.

## Release identity and recovery

The Azure user-assigned identity `lendwise-github-release` trusts GitHub's OIDC issuer and the exact production environment subject for this repository. The audience is `api://AzureADTokenExchange`. Keep repository and environment administration private. Anyone able to deploy arbitrary code could exercise the application's database access.

| Assignment scope | Permitted operations |
| --- | --- |
| Student subscription | Read subscription metadata including spending limit |
| Existing F1 plan | Read the plan and SKU |
| Lendwise web app only | Read the site and configuration, write site configuration |

The deployment job patches only `linuxFxVersion`. The Azure configuration write permission itself is broader than that field. There is no grant to create a plan, upgrade it, list private app settings or assign roles. To revoke future sign-ins, remove the identity's GitHub federated credential. Review existing role assignments and recent releases if access might have been misused.

## Operating limits

Use built-in logs and quota views. Avoid continuous keep-alive probes that consume free compute. On a quota stop, wait for reset. The archived Container Apps design and managed Azure database, storage and registry resources are outside this deployment.
