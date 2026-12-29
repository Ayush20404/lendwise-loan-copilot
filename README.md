# Lendwise · SME Loan Copilot

[![CI](https://github.com/Ayush20404/lendwise-loan-copilot/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Ayush20404/lendwise-loan-copilot/actions/workflows/ci.yml)
[**Play the case walkthrough**](https://lendwise-ayush20404.azurewebsites.net/demo) · [Reviewer sign-in](https://lendwise-ayush20404.azurewebsites.net/login) · [Architecture](docs/architecture.md) · [Test evidence](docs/agent-evaluation.md)

Loan reviewers need to find figures in supporting documents, explain where each figure came from and track missing evidence. Lendwise brings those steps into one workspace. A reviewer can inspect a source page, run a versioned checklist, ask for a draft memo and assign follow-up work. A human remains responsible for every lending decision.

[![A fictional closing balance of INR 1,694,000 traced to page one of a two-page statement. Open the walkthrough.](docs/case-review.svg)](https://lendwise-ayush20404.azurewebsites.net/demo)

**Try it without an account.** The five-step replay uses [recorded synthetic results](apps/web/src/app/demo/recording.json) checked against the actual workflow in CI. [Open the sample statement](sample-data/synthetic-business-bank-statement.pdf) to verify the answer. The free host can take a minute to wake up. The private workspace requires an assigned Auth0 role.

## How the review works

1. **Intake.** A reviewer creates a case. PostgreSQL records the case and the first audit event in one transaction.
2. **Evidence.** The API accepts a PDF, PNG or JPEG up to 10 MB. PDF.js extracts text. Poppler and Tesseract handle scans. PostgreSQL full-text search returns ranked pages with source links.
3. **Checks.** A fictional policy checks the amount band, attachments and readable text. Each run stores a snapshot. A pass means the sample checks passed. It says nothing about creditworthiness.
4. **Assistant.** Four read-only tools retrieve case facts, the latest policy snapshot, search results and individual pages. The API validates tool arguments, binds them to the open case and allows up to three calls per question. Conflicting balance evidence prompts manual review.
5. **Follow-up.** Information requests and escalations create dated tasks. Completion writes an audit event. Auditors can inspect the file and traces with read-only access.

## Architecture

```mermaid
flowchart LR
  A[Reviewer or auditor] --> W[Next.js · React]
  W <-->|OIDC + PKCE| I[Auth0]
  W -->|Signed session| F[Fastify · TypeScript]
  F --> P[(PostgreSQL)]
  F --> X[PDF.js · Tesseract]
  F --> T[Case tools]
  T --> P
  F -. Local generation .-> O[Ollama · Qwen3 4B]
```

| | Local development | Hosted portfolio |
| --- | --- | --- |
| Runtime | Docker Compose, web and API containers | Azure App Service Linux F1, one container with a private API |
| Identity | Local reviewer and auditor accounts | Auth0 with role claims |
| Data | PostgreSQL 17 and a file volume | Neon PostgreSQL including document bytes |
| Assistant | Qwen3 through Ollama plus deterministic tools | Deterministic tools and templates, no hosted LLM |

The [review agent](apps/api/src/agent/reviewAgent.ts) handles labeled balances, policy results and memo drafts directly. In local mode the model can request additional tools for other questions. Answers, source references and tool calls are saved for inspection. Generated answers and OCR can be wrong. Use only fictional data.

## Run locally

Install Node.js 22 or newer and Docker Desktop with Linux containers. Start in the repository root. The following commands use PowerShell.

```powershell
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
node -p "require('node:crypto').randomBytes(48).toString('base64url')"
```

Put the generated value in `AUTH_SESSION_SECRET` in `.env`. Set your own demo usernames and passwords for both roles. Keep `AUTH_MODE=demo`. Use `AGENT_MODE=tools` for the hosted-style flow. For generation, run `ollama pull qwen3:4b`, keep Ollama running and set `AGENT_MODE=ollama`.

```powershell
docker compose up -d --build --wait
docker compose port web 3000
```

Open [localhost:3000](http://localhost:3000) or the printed port. If ports are occupied, set `WEB_HOST_PORT=3002` and `API_HOST_PORT=4001` in `.env` before starting Compose. Use the local credentials you configured. See [local operations](docs/local-operations.md) for backups and development.

## Verification

| Command | What it checks |
| --- | --- |
| `npm run build` | TypeScript API and Next.js production build |
| `npm run check:portfolio` | 15 deterministic scenarios, API authorization, PDF extraction, follow-up idempotency, alerts, replay consistency and a PostgreSQL restore in disposable Docker storage |
| `npm run check:portfolio -- --ollama --report` | Adds a real local Qwen request and writes a Git-ignored JSON report |
| `npm run eval:agent` | Three baseline prompts against a running local API with the prepared case |
| `npm run verify:live` | Signed-out Azure checks, including Auth0 redirects, PKCE and access controls |

GitHub Actions builds the workspaces and images, runs the isolated suite and checks runtime packages. A separate manual workflow publishes a commit-tagged [container image](https://github.com/users/Ayush20404/packages/container/package/lendwise-loan-copilot) and deploys with short-lived Azure credentials. See the [release guide](docs/azure-deployment.md) for spending guards and rollback.

## Explore the implementation

[REST endpoints](docs/api.md) · [Milestones](docs/project-roadmap.md) · [Demo and CV notes](docs/portfolio.md) · [Security and CI](docs/ci-security.md) · [Learning roadmap](docs/learning-roadmap.md)

This is a student portfolio for synthetic SME case management. It has no real lender policy or customer data. Metrics and rate limits are process-local. The service has no uptime commitment or approval for regulated workloads.
