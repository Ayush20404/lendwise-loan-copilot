# Student portfolio deployment

This profile is for synthetic demonstrations. Azure [App Service Linux F1](https://azure.microsoft.com/en-us/pricing/details/app-service/linux/) has a small daily CPU quota and no uptime guarantee. Use only a verified [Azure for Students](https://azure.microsoft.com/en-in/free/students/) subscription with its spending limit on, no payment method and no paid add-ons. If F1 is unavailable, stop. Never accept an upgrade as a fallback.

## Runtime

The portfolio Docker image runs Next.js on port 8080 and Fastify on loopback port 4000. Only the web port is exposed. Startup applies migrations without loading local records. PostgreSQL holds original document bytes alongside metadata, so private uploads survive container restarts. Local Compose still uses the upload volume.

Use a dedicated [Neon Free](https://neon.com/pricing) project with a direct PostgreSQL endpoint and no billing method. Use small synthetic files and expect suspension at free limits. The hosted assistant runs case tools and quotes evidence. Keep Ollama on the local machine for model generation. Never expose its local port to the internet.

## First release

1. From the public repo's default branch, run **Publish portfolio image or deploy to Azure Free** with **publish**. Make only the portfolio GHCR package public. Use the full source commit SHA as the image tag.
2. Use a dedicated Linux F1 plan and a single HTTPS-only Web App tagged `project=loan-copilot`. Set `WEBSITES_PORT=8080`. Disable Always On and additional paid monitoring. Use the default Azure hostname.
3. In Auth0 Free, configure a Regular Web Application with client secret POST authentication. Set the origin to the exact HTTPS site origin, callback to `/api/auth/oidc/callback` and logout to `/login` on that origin. Restrict access to designated users. Add [the post-login Action](../deploy/auth0/post-login.js) with Action secret `LOAN_CLIENT_ID` equal to the public client ID. Deploy it and attach it to Login. Assign exactly one of `reviewer` and `auditor` to each authorized test user. Users without an assigned role are denied.
4. Set private app settings directly at the host. Provide `APP_BASE_URL`, `OIDC_ISSUER_URL`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `DATABASE_URL` with `sslmode=verify-full`, and independent random values of at least 32 bytes for `AUTH_SESSION_SECRET` and `OIDC_STATE_SECRET`. Never put them into the image, source control, tickets or logs.
5. Restrict the production GitHub environment to the protected default branch. Use Azure federated identity scoped to the site's release operations and read access to the plan and subscription. Set environment variables `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`, `AZURE_STUDENT_QUOTA_ID`, `AZURE_RESOURCE_GROUP`, `AZURE_WEB_APP`. Record the quota ID only after confirming the student offer. Use the repository's exact GitHub environment subject for federation.
6. Run **deploy** with the full published SHA. The script checks spending limit, plan, site tag and HTTPS. It polls `/api/ready` for the revision, API, database and issuer discovery. It requests the previous GHCR image on failure when one is available. An image rollback leaves migrations in place. Keep schema changes backward compatible and retain a private backup.
7. Before sharing a login URL, confirm reviewer and auditor access, rejected unauthorized writes, logout and the synthetic case flow. Role changes can take up to an hour to affect existing sessions. Keep the deployment limited to synthetic data.

## Operating limits

Use built-in logs and quota views. Avoid continuous keep-alive probes that consume free compute. On a quota stop, wait for reset. The archived Container Apps design and managed Azure database, storage and registry resources are outside this deployment.
