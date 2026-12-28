# Lendwise · SME Loan Copilot

An evidence-led assistant for SME loan operations. It helps organize application documents, identify missing or inconsistent information, apply transparent sample policy checks, and prepare a credit file for human review. It does not make lending decisions.

## Project status

[Open the hosted portfolio](https://lendwise-ayush20404.azurewebsites.net/login) · [Release checks](docs/azure-deployment.md) · [Container image](https://github.com/users/Ayush20404/packages/container/package/lendwise-loan-copilot)

Use **Continue with organization sign-in** and an assigned Auth0 identity. Visitors without a role cannot read cases. The first request after idle time can take a minute on the free plan. Use synthetic data only.

The local edition uses Next.js, Fastify, PostgreSQL and Ollama. Reviewers can create a case, upload a synthetic statement, extract text with OCR, search by source page, run sample policy checks and record follow-ups. Auditors get read-only access.

The [student hosting profile](docs/azure-deployment.md) uses a single container with Auth0 and PostgreSQL. The hosted assistant retrieves case facts, policy snapshots and cited excerpts without a paid model. Run the local edition for generative answers with Qwen.

For milestone scope, completion estimate, and the remaining implementation sequence, see [the project roadmap](docs/project-roadmap.md).

Run the local agent baseline evaluator with `npm run eval:agent`. It checks expected tools, document citation presence, and response latency against the running API. See [agent evaluation](docs/agent-evaluation.md) for prerequisites, skips, and report options.

## Workspace

- `apps/web` — Next.js reviewer application
- `apps/api` — Node.js REST API
- `packages/shared` — shared API and domain types
- `docs` — architecture and learning notes

## Safety and data

Use synthetic data only. Keep evidence traceable to its source. Consequential lending decisions remain with a human reviewer.

## Local sign-in

The dashboard and API require a signed session. The local reviewer can read and update the demo workflow; the auditor is read-only. Credentials and the signing secret live in `.env`, which is ignored by Git. On first setup, copy `.env.example` to `.env`, replace all password and signing-secret placeholders, and keep these credentials private. Node can generate a session secret with `node -p "require('node:crypto').randomBytes(48).toString('base64url')"`.

The local web app uses an `HttpOnly`, `SameSite=Strict` session cookie. Hosted sign-in uses Auth0 Authorization Code + PKCE with secure `SameSite=Lax` cookies for the cross-site callback. The API verifies the signature and role on each protected request. Local Compose ports bind to loopback. Demo accounts are available only in `AUTH_MODE=demo`.

The auditor role can read case evidence, prior agent traces, and review activity. Reviewer-only writes—including document upload/extraction, sample checks, new assistant runs, activity entries, and task completion—are denied by the API and hidden in the case UI. Baseline security headers are set by both the web app and API. See [system architecture](docs/architecture.md) and [local operations](docs/local-operations.md) for request flows, security boundaries, backup, and restore steps.

## Local development

The project targets Node.js 22 or newer. Install dependencies with `npm install` after Node is available, then use the workspace scripts documented here as the app is implemented.

Build both workspaces with `npm run build` (`npm run build:api` and `npm run build:web` are also available individually). The GitHub Actions workflow uses the lockfile, runs this build, and validates the Compose configuration; see [CI and security baseline](docs/ci-security.md).

## Run the full stack with Docker Compose

Compose starts PostgreSQL, the Fastify API, and the production Next.js web app. Before the first run, create and populate `.env` as described above. The API waits for database health, applies serialized migrations, loads synthetic seed cases only in local demo mode, and stores uploaded files in a named volume. On Windows Docker Desktop, the API container reaches local Ollama through `host.docker.internal:11434`; Ollama must remain running on the host for agent requests.

```powershell
docker compose up --build -d
```

Open `http://localhost:3000`. The API is published at port `4000`. If those ports are already used by the host development servers, run Compose on alternate ports:

```powershell
$env:API_HOST_PORT = "4001"
$env:WEB_HOST_PORT = "3002"
docker compose up --build -d
```

Then open `http://localhost:3002`. To inspect service startup, use `docker compose ps` and `docker compose logs -f api web`. `docker compose down` stops the containers and preserves database/uploads volumes; `docker compose down --volumes` removes that local demo data.

Create a PostgreSQL custom-format backup with `npm run db:backup`. Restore only after stopping `api` and `web`, and only with an explicit confirmation flag: `npm run db:restore -- .\backups\<dump-file>.dump --confirm`. Backup files are written under the Git-ignored `backups/` directory. See [the local operations runbook](docs/local-operations.md) for recovery details and upload-volume limitations.

## Database-backed API slice

`GET /api/v1/loan-cases` returns loan cases from PostgreSQL in a stable `{ data, meta }` response. Each case has an ID, business name, requested amount in INR, workflow status, and update timestamp. The dashboard fetches this endpoint on the server and shows an error or empty state when appropriate.

With Docker Desktop installed and running, start PostgreSQL with `npm run db:up`, apply SQL migrations with `npm run db:migrate`, and load synthetic cases with `npm run db:seed`. Start the API with `npm run dev:api` and the web app with `npm run dev:web`. The API listens on port 4000 and the web app on port 3000 by default. To point the web app at another API address, set `LOAN_API_BASE_URL` in its runtime environment.

The Compose database credentials are for local development only. The database volume survives `npm run db:down`; use `docker compose down --volumes` when you deliberately want to remove the local database data.

## Case detail and document intake

Click a case ID to open its detail page. The detail API returns the case plus its document metadata. The upload endpoint accepts one PDF, JPEG, or PNG file up to 10 MB and stores it under a generated name in the local `storage/uploads` directory. Original filenames are stored as metadata; the browser downloads files through a case-scoped route. Uploaded documents are ignored by Git and should remain synthetic for this learning project.

- `GET /api/v1/loan-cases/:caseId` — case details and attached document metadata
- `POST /api/v1/loan-cases/:caseId/documents` — multipart upload using the `document` field
- `GET /api/v1/loan-cases/:caseId/documents/:documentId/content` — download a file belonging to that case
- `POST /api/v1/loan-cases/:caseId/documents/:documentId/extract` — extract selectable PDF text and run bounded OCR on scanned PDF pages or uploaded images
- `GET /api/v1/loan-cases/:caseId/documents/:documentId/pages` — retrieve extracted text with page numbers

Selectable PDF text is extracted directly. Scanned PDFs and uploaded images use Tesseract and Poppler in the API image; OCR is capped at 10 scanned pages per document and OCR text may contain recognition errors that require reviewer verification. On a case page, **Search case evidence** searches extracted pages using PostgreSQL full-text search and returns source document names, page numbers, and short excerpts. Search only includes documents whose text has already been extracted; this search is retrieval, not an AI-generated conclusion.

- `GET /api/v1/loan-cases/:caseId/evidence?q=...` — search extracted page text and return up to 20 ranked, page-linked matches
- `POST /api/v1/loan-cases/:caseId/policy-checks/run` — evaluate and save a versioned sample review-readiness snapshot
- `GET /api/v1/loan-cases/:caseId/policy-checks/latest` — retrieve the latest saved snapshot
- `POST /api/v1/loan-cases/:caseId/agent/review` — ask the local case assistant to answer a question using read-only tools
- `GET /api/v1/loan-cases/:caseId/agent/runs` — retrieve the five most recent saved agent answers and tool traces
- `GET /api/v1/loan-cases/:caseId/activities` — list the latest reviewer workflow events for a case
- `POST /api/v1/loan-cases/:caseId/activities` — append a reviewer note, information request, or escalation to the case audit trail
- `GET /api/v1/loan-cases/:caseId/follow-up-tasks` — list generated open and completed workflow tasks
- `POST /api/v1/loan-cases/:caseId/follow-up-tasks/:taskId/complete` — complete an open task and append an audit event
- `GET /api/v1/follow-up-tasks` — list open follow-ups across all cases for the operations dashboard
- `POST /api/v1/loan-cases` — create a synthetic case and audit the case-created event (reviewer only)

The sample policy checklist uses a fictional INR 50 lakh review band, checks whether supporting documents are attached, and checks whether PDF text is available for inspection. It reports `pass`, `needs_information`, or `review_required`, with evidence references. It is a workflow demonstration only, not credit underwriting, eligibility guidance, or an automated lending decision.

## Local case review agent

The case page includes a local-model assistant. Ollama runs the selected `qwen3:4b` model on the developer machine, so this path does not require a hosted model API key or depend on a hosted provider's request quota. The API exposes read-only tools to inspect case fields and document metadata, search extracted evidence with page references, read a complete extracted page, and read the latest saved policy check. A small backend router selects and runs the first required tool before generation, because small local models can skip tool calls; the model receives that verified result and may request additional tools when needed. The API validates tool inputs, caps a request at three tool calls and a 120-second model request, records the answer and tool trace in PostgreSQL, and presents source-page links. The five most recent answers and tool traces load after refresh. Model responses can be slower on CPU-only hardware.

## Human review activity

Reviewers can append a note, an information request, or an escalation to a case activity log. PostgreSQL records the verified demo reviewer identity, action, timestamp, and note; the API validates the action and note length. Information requests automatically create a follow-up due in three calendar days, and escalations create a reviewer task due in one calendar day. Completing a task updates its state and writes a separate audit event in one database transaction. The dashboard aggregates open tasks across cases and links each task back to its case. These demo timings are not regulatory service levels. The workflow does not change lending status or make a lending decision. The reviewer/auditor session is local demo authentication, not real staff identity.

Install Ollama for Windows from [Ollama's official download page](https://ollama.com/download/windows), then open a new terminal and run `ollama pull qwen3:4b`. Leave the Ollama app/service running while using the assistant. Optional settings are `OLLAMA_BASE_URL` and `OLLAMA_MODEL` in `.env`; defaults are `http://127.0.0.1:11434` and `qwen3:4b`.

For the live Azure F1 configuration, release verification and recovery steps, see the [deployment guide](docs/azure-deployment.md).
