# Learning roadmap

Use these seven lessons with the running application. For each one, predict the outcome, run the experiment, inspect the result and explain it without reading the code.

1. **Git and npm workspaces.** Follow a commit from a local diff to its GitHub Actions run. Identify which package owns each script.
2. **REST and TypeScript.** Trace a request from the dashboard through a Next.js handler to Fastify. Compare signed-out, auditor and reviewer requests.
3. **PostgreSQL.** Follow a case insert and its audit record through one transaction. Explain the migration lock and run the disposable restore drill.
4. **Evidence.** Upload the sample once. Compare the original page with its extracted text. Explain when OCR is needed.
5. **Retrieval and tools.** Search for invoice, then ask for the closing balance. Explain the difference between retrieving pages and checking an amount. Compare Qwen with tools-only mode.
6. **Automation.** Request more information. Trace the resulting task to completion and explain how a repeat request avoids duplicating the completion event.
7. **Delivery.** Inspect the release workflow, spending guard, rollback test and API health screen. Present the [case walkthrough](portfolio.md).

See the [implementation audit](project-roadmap.md) for release evidence and the remaining limitations.

At each stage, explain the concept, implement a small slice, and write down the design tradeoffs and an interview-ready explanation.

## REST slice notes

- Resource: loan cases.
- Read operation: `GET /api/v1/loan-cases`.
- Response envelope: `data` contains records; `meta` contains total count and response time.
- The API uses an explicit response schema and TypeScript types so the contract is inspectable.
- The web server fetches the API at request time, then derives dashboard counts from the returned records.
- The initial list endpoint used in-memory synthetic cases; the current endpoint reads synthetic seed data from PostgreSQL. The API verifies the signed session before reading cases. The list is currently unpaginated.

## PostgreSQL slice notes

- `loan_cases` stores the case ID, business name, amount in INR, status, and update timestamp.
- A database `CHECK` constraint restricts status values; the API translates database column names into the public JSON contract.
- SQL migrations are recorded in `schema_migrations` and wrapped in a transaction.
- The seed script is repeatable: it inserts the synthetic IDs once and leaves existing rows untouched.
- `GET /health` is a liveness check; `GET /health/ready` checks whether PostgreSQL is reachable.
- The API uses a connection pool. The endpoint returns `503` when the database query fails rather than silently serving stale in-memory data.

## Document intake slice notes

- Case detail is a separate REST resource at `GET /api/v1/loan-cases/:caseId`.
- Documents are related to a case by a foreign key and listed newest first.
- Uploads are restricted by type and size, written under generated filenames, and downloaded only through a case-scoped API route.
- The API checks basic PDF, PNG, and JPEG signatures in addition to the client-provided MIME type.
- PDF.js extracts selectable text by page; page number is stored beside extracted text for source traceability.
- Scanned pages with no selectable text can be processed through bounded Tesseract OCR; background job processing and malware scanning remain later milestones.
- Development output and production build output use separate Next.js directories to avoid clobbering a running dev server.
- The Next.js server proxies upload and download requests so the browser does not need cross-origin API access.
- PostgreSQL full-text search ranks extracted page text and returns document and page references with each excerpt. Search terms and document text remain ordinary data; results are not LLM claims.
- OCR output feeds the same page-linked evidence search and sample policy checks. OCR is fallible and requires reviewer verification; malware scanning and retention controls remain later work.

## Evidence search slice notes

- A GIN index over `to_tsvector('simple', extracted_text)` supports page-level search without an external search service.
- Search is scoped to one loan case, validates query length, and limits results to 20.
- Each result carries the source document ID, original filename, page number, and PostgreSQL-generated excerpt. The UI uses React text rendering and safe mark parsing, not raw HTML insertion.
- The assistant uses this retrieval operation through `search_case_evidence`. It does not assess creditworthiness or create a loan decision.

## Policy review slice notes

- The sample rules are pure TypeScript functions with a visible version (`DEMO-SME-OPS-1.0`) and explicit inputs from case fields and attached-document metadata.
- Each run stores its policy version, timestamp, overall state, and finding snapshots in PostgreSQL so later document changes do not rewrite a previous run.
- Findings distinguish `pass`, `needs_information`, and `review_required`; none means an application is approved or declined.
- The amount band is a fictional UI demonstration threshold. It is not a real lender policy and must not be used for credit decisions.
- Provider-neutral review tools expose case summary, page-linked evidence search, and latest policy snapshot. Tool inputs are validated and tools are read-only; an Ollama adapter maps them to the local model's function-call schema.
- A deterministic backend router executes the first required tool before generation, since a small local model may skip tool calls. The Qwen3 model gets the verified result, can request more tools, treats document text as untrusted, cites file and page for document claims, and avoids credit decisions. The orchestrator caps each request at three calls and records the model, question, answer, tool trace, and sources.

## Human review and audit activity slice

- Reviewers can append a case note, information request, or escalation event. Each entry stores a case ID, demo reviewer identity, event type, note, and server-assigned timestamp.
- The activity API validates event types and note length; database constraints enforce the same action set and note bounds.
- Information requests create a follow-up task due in three calendar days; escalations create a reviewer task due in one calendar day. A unique source-activity constraint prevents duplicate tasks for one activity.
- Task completion and its audit activity are written in one PostgreSQL transaction. Repeating completion is idempotent and does not create duplicate completion events.
- The operations dashboard fetches all open tasks ordered by due date and links them back to the case activity section. The queue is a live database query; it does not require a separate synchronization job.
- Events are append-only through this interface. No action changes lending status or represents a credit decision.
- Due-date rules are synthetic demo timing. There is no email/SMS provider, background scheduler, or real SLA policy in this slice.
- The visible actor identity comes from a signed reviewer session; auditors are read-only. Hosted OIDC uses Auth0 and PKCE with a single tenant.
- Interview explanation: the event is a record of a human workflow action, persisted separately from case state so the history remains inspectable without implying that an AI or note changed the application outcome.
