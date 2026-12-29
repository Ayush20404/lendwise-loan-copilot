# System architecture

## Runtime view

```mermaid
flowchart LR
  Browser[Reviewer or auditor browser] -->|HTTP-only session cookie| Web[Next.js web app]
  Web -->|Bearer session token| API[Fastify REST API]
  API -->|SQL and migrations| DB[(PostgreSQL)]
  Web <-->|Hosted sign-in| ID[Auth0]
  API -->|Hosted document bytes| DB
  API -->|Local files| Files[(Upload volume)]
  API -->|Local edition only| Ollama[Ollama on developer host]
  API -->|page-linked search| DB
  API -->|case activity and agent trace| DB
```

The browser talks to Next.js only. In local demo mode, Next.js stores the signed API session in an HTTP-only cookie. In OIDC mode, it validates the Auth0 authorization-code response with PKCE, maps an allowlisted role claim, then stores the application session in the same cookie boundary. Next.js forwards the signed token to the API from server routes. Browser JavaScript cannot read the token. The API verifies the signature and role on each protected request. Health probes and login are public; case data requires a valid session.

## Request paths

### Read a case

1. Middleware sends signed-out requests for the dashboard and case pages to `/login`.
2. The browser sends its session cookie to Next.js.
3. A server component or route handler forwards the signed token as `Authorization: Bearer ...` to Fastify.
4. Fastify verifies the HMAC signature and expiry, then the repository queries PostgreSQL.
5. The response returns through Next.js. A case-scoped API route serves uploaded bytes from a local volume in Compose or PostgreSQL on F1. Azure Blob is an unused optional adapter.

### Ask the case assistant

1. The reviewer submits a question to the web route handler.
2. Fastify verifies reviewer role and validates question size.
3. A deterministic router selects a read-only tool; the API validates the tool arguments and scopes reads to the current case.
4. PostgreSQL full-text search returns page-linked excerpts. The hosted app formats these tool results directly. In local mode Qwen3 can request more tools within the configured call limit.
5. The API saves the question, answer, tools, and source references as an agent run. The UI shows the trace and source pages.

Uploaded text is untrusted evidence. Tool outputs do not authorize the model to change a case or make a lending decision. Reviewer actions and system-generated follow-ups are stored separately in the audit/activity tables.

### Evidence checks and recovery

A balance request reads up to two matching pages and requires a labeled INR figure. Ambiguous or conflicting results ask the reviewer to inspect the evidence. The memo uses case fields, the latest policy snapshot and statement references. When local generation misses requested case fields or fails the output checks, a labeled case-record fallback can supply the verified amount and status. Unreachable models can still produce a service error.

The public replay uses a checked-in synthetic recording. CI reproduces the workflow and compares the content. The authenticated `/operations` page reads aggregate metrics over the last 500 API requests. The last 20 drive warnings for 5xx responses, throttling and p95 latency of at least five seconds. Restarting resets this window.

## Boundaries and failure behavior

- PostgreSQL is the durable source of truth for cases, extracted page text, policy snapshots, agent runs, activity, and tasks.
- Local uploads require a separate volume backup. The hosted PostgreSQL database includes uploaded bytes, so treat its backups as private documents.
- The model is a replaceable adapter behind the agent service. Ollama is local and may be slow or unavailable; REST routes return a service error rather than making up evidence.
- There is no asynchronous job broker yet. Text extraction and model work run in API requests with size, rate, and time limits.
- OCR uses Tesseract/Poppler in the API container and is page/time bounded. OCR text remains fallible and must be compared with the source page.
- The hosted app exposes only Next.js on Azure App Service F1. Fastify listens on loopback. The web process receives Auth0 settings and the API process receives the database connection.
- Both editions are limited to synthetic demonstrations. Real lending use requires a separate security, privacy and operational review.

## Glossary

| Term | Meaning in this project |
| --- | --- |
| REST resource | A named API object, such as `/api/v1/loan-cases/:caseId`, accessed with HTTP methods. |
| Repository | The API module that translates domain operations into parameterized SQL queries. |
| Evidence provenance | The document ID and page number that show where a retrieved fact came from. |
| Tool call | A validated request from the agent orchestrator to a specific read-only case function. |
| Deterministic router | Code that chooses a required tool before generation so the model cannot skip key evidence retrieval. |
| HMAC session | A signed, expiring token. The API can detect a changed token without storing server-side session state. |
| RBAC | Role-based access control. Reviewer and auditor roles have different write permissions. |
| Idempotency | Repeating an operation produces no duplicate side effect; task completion follows this pattern. |
| Health check | A lightweight endpoint/container probe used to determine whether a service can receive traffic. |
| Human-in-the-loop | A person remains responsible for review and lending decisions; the app organizes evidence and workflow. |

## Interview explanation prompts

- Why does the browser use a Next.js server proxy instead of calling the API directly? Explain cookie isolation, same-origin behavior, and where authorization is still enforced.
- Why is a deterministic tool routed before model generation? Explain small-model tool reliability and the difference between fetching evidence and interpreting it.
- How would you scale rate limits and sessions to multiple API replicas? Discuss shared state, OIDC, and identity-aware limits.
- What would change before real financial documents are accepted? Discuss tenant isolation, managed identity/secrets, malware scanning, encryption, retention, monitoring, and formal policy review.
- How would you make OCR and model requests asynchronous? Explain a durable job queue, idempotent job records, retry policy, dead-letter handling, and status polling.
