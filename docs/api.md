# Fastify API reference

Use the signed token from `POST /api/v1/auth/login` with a local demo account as a Bearer token. The hosted edition obtains a session through Auth0. The web server handles the token and proxies requests to the private API. Roles are verified server-side.

`GET /api/v1/auth/session` returns the current user. `GET /api/v1/operations` returns aggregate timings and alerts. Both require a valid session. Health endpoints are `/health` and `/health/ready`.

## Database-backed API slice

`GET /api/v1/loan-cases` returns loan cases from PostgreSQL in a stable `{ data, meta }` response. Each case has an ID, business name, requested amount in INR, workflow status, and update timestamp. The dashboard fetches this endpoint on the server and shows an error or empty state when appropriate.

With Docker Desktop installed and running, start PostgreSQL with `npm run db:up`, apply SQL migrations with `npm run db:migrate`, and load synthetic cases with `npm run db:seed`. Start the API with `npm run dev:api` and the web app with `npm run dev:web`. The API listens on port 4000 and the web app on port 3000 by default. To point the web app at another API address, set `LOAN_API_BASE_URL` in its runtime environment.

The Compose database credentials are for local development only. The database volume survives `npm run db:down`.

## Case detail and document intake

Click a case ID to open its detail page. The detail API returns the case plus its document metadata. The upload endpoint accepts one PDF, JPEG, or PNG file up to 10 MB and stores it under a generated name in the configured storage backend. Original filenames are stored as metadata; the browser downloads files through a case-scoped route. Uploaded documents are ignored by Git and should remain synthetic for this learning project.

- `GET /api/v1/loan-cases/:caseId` — case details and attached document metadata
- `POST /api/v1/loan-cases/:caseId/documents` — multipart upload using the `document` field
- `GET /api/v1/loan-cases/:caseId/documents/:documentId/content` — download a file belonging to that case
- `POST /api/v1/loan-cases/:caseId/documents/:documentId/extract` — extract selectable PDF text and run bounded OCR on scanned PDF pages or uploaded images
- `GET /api/v1/loan-cases/:caseId/documents/:documentId/pages` — retrieve extracted text with page numbers

Selectable PDF text is extracted directly. Scanned PDFs and uploaded images use Tesseract and Poppler in the API image; OCR is capped at 10 scanned pages per document and OCR text may contain recognition errors that require reviewer verification. On a case page, **Search case evidence** searches extracted pages using PostgreSQL full-text search and returns source document names, page numbers, and short excerpts. Search only includes documents whose text has already been extracted; this search is retrieval, not an AI-generated conclusion.

- `GET /api/v1/loan-cases/:caseId/evidence?q=...` — search extracted page text and return up to 20 ranked, page-linked matches
- `POST /api/v1/loan-cases/:caseId/policy-checks/run` — evaluate and save a versioned sample review-readiness snapshot
- `GET /api/v1/loan-cases/:caseId/policy-checks/latest` — retrieve the latest saved snapshot
- `POST /api/v1/loan-cases/:caseId/agent/review` — ask the case assistant to answer a question using read-only tools
- `GET /api/v1/loan-cases/:caseId/agent/runs` — retrieve the five most recent saved agent answers and tool traces
- `GET /api/v1/loan-cases/:caseId/activities` — list the latest reviewer workflow events for a case
- `POST /api/v1/loan-cases/:caseId/activities` — append a reviewer note, information request, or escalation to the case audit trail
- `GET /api/v1/loan-cases/:caseId/follow-up-tasks` — list generated open and completed workflow tasks
- `POST /api/v1/loan-cases/:caseId/follow-up-tasks/:taskId/complete` — complete an open task and append an audit event
- `GET /api/v1/follow-up-tasks` — list open follow-ups across all cases for the operations dashboard
- `POST /api/v1/loan-cases` — create a synthetic case and audit the case-created event (reviewer only)

The sample policy checklist uses a fictional INR 50 lakh review band, checks whether supporting documents are attached, and checks whether PDF text is available for inspection. It reports `pass`, `needs_information`, or `review_required`, with evidence references. It is a workflow demonstration only, not credit underwriting, eligibility guidance, or an automated lending decision.
