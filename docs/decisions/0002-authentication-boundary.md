# ADR 0002: Authentication and authorization boundary

- **Status:** Accepted; local demo implementation and reviewer/auditor role boundary implemented
- **Decision date:** 2026-12-28

## Context

The Next.js application reads data in server components and proxies browser mutations through route handlers. The Fastify API is also published on a host port. A page-only login would therefore leave API endpoints callable directly, while protecting only the API would leave the reviewer pages without a useful sign-in flow.

## Decision

Build the first authentication slice as a local demo identity flow with the same signed session checked by both the web boundary and API. Keep credentials and the signing secret in ignored local environment configuration. Never store the bearer/session token in browser local storage.

Use two roles:

| Role | Allowed actions |
| --- | --- |
| `reviewer` | Read cases and evidence; upload and extract documents; run sample policy checks and the case assistant; append review activities; complete follow-up tasks |
| `auditor` | Read cases, documents, evidence, policy snapshots, and activity history; no case-changing actions |

## Request flow

1. A reviewer or auditor submits credentials to a same-origin Next.js login route.
2. The API validates the demo account and returns a short-lived signed session.
3. The Next.js route stores the session in an `HttpOnly`, `SameSite` cookie. The cookie is `Secure` whenever HTTPS is used.
4. Server-rendered pages and Next.js API proxies forward the session to Fastify in an authorization header.
5. Fastify verifies the signature and expiry on every protected API request. It derives the actor and role from the verified session, never from a caller-supplied name or role header.
6. Fastify applies role checks to write operations. API health routes and the login route are the only unauthenticated endpoints.

## Session and browser protections

- Use a cryptographically random signing secret from environment configuration. Fail closed when it is missing or too short.
- Use a bounded session lifetime and an explicit logout that expires the cookie.
- Use `HttpOnly`, `SameSite=Strict`, `Path=/`, and `Secure` under HTTPS. Keep the UI and API on the same site and do not enable permissive CORS.
- Validate same-origin requests for state-changing browser routes. Keep the existing rate limits on login and expensive operations.
- Bind local Compose ports to loopback while demo credentials are in use.
- Keep demo credentials out of Git. Use synthetic data only.

## Production OIDC path

The web app now has a provider-neutral OpenID Connect Authorization Code flow using PKCE S256, one-time state and nonce checks, HTTPS issuer discovery, encrypted short-lived browser transaction state, and RP-initiated logout when the provider advertises an end-session endpoint. The client secret remains server-side. The web BFF maps an allowlisted provider role claim to `reviewer` or `auditor`, then issues the same short-lived HMAC session format that the API verifies. Local password login is disabled when `AUTH_MODE=oidc`.

Auth0 is the selected provider for this project. It still needs a tenant, a Regular Web Application/client, HTTPS callback and logout URLs for the hosted app, the client secret, and an Auth0 Action that adds an explicit role claim. Store these settings in hosted secret storage. Enable secure cookies and HTTPS before setting `AUTH_MODE=oidc` in a hosted environment. The local `.env.example` documents the variables; no Auth0 tenant or credential has been created in this workspace.

## Consequences and limits

- Demo password mode remains for laptop-only synthetic data. OIDC delegates primary identity, MFA, and account lifecycle to Auth0; those provider controls must be enabled and verified by the tenant administrator.
- Existing application sessions remain valid until their one-hour expiry after an account is disabled at the provider. Immediate revocation and back-channel logout would require a server-side session store or provider event integration.
- Keep the API verifier and role policy small enough to replace with OIDC issuer/audience validation later. A future production deployment should use an organization identity provider and map trusted claims to application roles.
- The API remains the authorization authority. Hiding a button in the dashboard is only a usability feature and never replaces the API role check.
- Reviewer audit events must use the authenticated session subject and display name rather than the current fixed demo identity.

## Implementation sequence

1. Add environment-backed demo reviewer and auditor accounts plus a signed, expiring API session. **Implemented.**
2. Add the login/logout UI and protect dashboard routes. **Implemented.**
3. Forward the session through every server-rendered data request and Next.js API proxy. **Implemented.**
4. Enforce reviewer-only mutations in Fastify and derive audit actors from the session. **Implemented.**
5. Verify the reviewer and auditor session paths, protected API behavior, cookie forwarding, and role-denied writes. **Implemented and verified locally.**
6. Add generic OIDC Authorization Code + PKCE support, claim-to-role mapping, secure temporary transaction cookies, and provider logout. **Implemented; requires Auth0 tenant configuration before activation.**

## Interview explanation

Authentication answers “who is making this request?” Authorization answers “what may that identity do?” The browser session is verified at the API boundary, and the API applies the role policy; the web UI does not get to grant itself access.
