# Project roadmap and completion audit

**Launch update** — The table below is a historical effort estimate. Its contributions add up to 90%. Live launch requires a verified host, database, working sign-in for both roles and a release check. The [free hosting profile](azure-deployment.md) supersedes the metered Container Apps design. No live release is claimed here.

**Audit date:** 2026-12-28  
**Overall estimate:** about **90% of the agreed implementation roadmap is represented in code and local deployment artifacts; about 10% remains**.

The percentage is an effort-weighted estimate of implementation work, not a code-line count or a production-readiness score. Each phase has a weight; its contribution is `phase weight × estimated completion`. It includes implementation of deployable adapters/workflows, but does not count cloud or Auth0 activation as complete. **No hosted deployment has occurred and the system is not ready for real financial data.**

## Milestone status

| Phase | Weight | Completion | Contribution | Current evidence | Main remaining work |
| --- | ---: | ---: | ---: | --- | --- |
| 1. Workspace and foundations | 5% | 80% | 4% | Git repository, npm workspaces, strict TypeScript API, architecture, glossary, and interview prompts | Practice clean commits/reviews and complete the learning artifacts |
| 2. REST API and case domain | 10% | 98% | 9.8% | Versioned endpoints, case creation with audit event, rate limits, signed-session verification, role-guarded writes, and API security headers | Pagination, edit lifecycle, and broader contract validation |
| 3. PostgreSQL and data model | 10% | 100% | 10% | Docker PostgreSQL, repeatable migrations, replica-safe migration lock, demo seed guard, pool, case/document/policy/agent/audit/task tables, and backup/restore scripts | Cloud database provisioning, monitoring, and restore exercise |
| 4. Reviewer UI and documents | 20% | 92% | 18.4% | Next.js dashboard, case creation, document intake, PDF/image OCR, page-linked evidence search, policy/activity UI, role-aware controls, and browser security headers | Durable background jobs, malware scanning, retention/lifecycle controls, and larger-file review |
| 5. Policy, retrieval, and agentic AI | 20% | 80% | 16% | Versioned sample checks, PostgreSQL retrieval, Ollama Qwen3, validated read-only tools, source trace, and a three-scenario tool/fact/citation baseline | More diverse evaluation cases, answer-quality calibration, and durable job handling for long runs |
| 6. Human review and automation | 15% | 92% | 13.8% | Signed reviewer/auditor sessions, Auth0-compatible OIDC + PKCE, role-claim allowlist, API-enforced writes, audit identity, follow-up tasks, and role-aware UI | Configure/verify a real Auth0 tenant, MFA/account lifecycle, notification adapter, SLA settings, and shared session/rate-limit state |
| 7. Delivery, evaluation, and portfolio | 20% | 90% | 18% | Full-stack Compose, health checks, CI image build, manual Azure deployment workflow, managed-identity Blob adapter, backup/restore, architecture and runbook docs | Provision Azure, run protected deployment/remote CI, configure monitoring and rollback, automate evaluation, and record portfolio walkthrough |
| **Total** | **100%** |  | **90%** |  | **10%** |

## Implemented product slices

- Synthetic SME cases are served by a Node.js/Fastify REST API backed by PostgreSQL.
- The Next.js reviewer dashboard shows cases and case detail.
- Case creation is reviewer-only and records a `case_created` audit activity in the same database transaction.
- Case-scoped document upload/download, selectable PDF text extraction, bounded OCR for scans/images, and page-linked PostgreSQL evidence search work in the local container setup.
- Document storage has a local-volume implementation and an Azure Blob implementation using managed identity when configured.
- Versioned sample review checks persist snapshots; they organize evidence and do not make lending decisions.
- The Ollama-backed assistant routes read-only case tools, saves traces, and cites source pages. Its three-scenario evaluation baseline passes tool, key-fact, and citation checks and measures latency; the CPU-only local Qwen3 case-summary request took about 67 seconds.
- Reviewer notes, information requests, and escalations are recorded. Requests/escalations create follow-up tasks; completion is audited transactionally.
- Demo signed sessions and Auth0-compatible OIDC Authorization Code + PKCE protect the API/dashboard paths. Reviewers can make workflow changes; auditors receive read-only API access. OIDC activation still requires provider configuration.
- The main dashboard aggregates open tasks across cases.
- The auditor UI hides reviewer-only operations; the API independently denies those requests. Both Next.js and Fastify add baseline security headers.
- PostgreSQL migrations use an advisory lock across replicas; demo data seeding is disabled in production/OIDC mode.
- Local PostgreSQL custom-format backup/restore scripts and an architecture/operations runbook are available; dump files remain outside Git.
- CI builds the API/web images. A protected manual GitHub Actions workflow builds commit-tagged images in ACR and updates pre-created Container Apps.

## Delivery sequence from here

1. **Full-stack containerization** — API, web, and PostgreSQL services, health-based startup, persistent local uploads, OCR runtime, and local Ollama host routing. Implemented; local container images should be rebuilt from the current source.
2. **Evaluation and observability** — a three-scenario synthetic baseline checks tools/facts/citations and reports latency/errors. Broader coverage, hosted metrics/alerts, and CI evaluation remain.
3. **Continuous integration and security basics** — CI compiles and builds production images; API request-rate protections, demo/OIDC authentication paths, role enforcement, headers, migration serialization, and backups are implemented. Remote CI, dependency/security review, distributed rate limits, and CSP remain.
4. **Deployment and portfolio** — Azure target architecture and manual deployment workflow are documented/implemented. Actual cloud resource creation and deployment, Auth0 tenant activation, production monitoring/rollback, and a polished walkthrough remain blocked on account/provider setup and owner operation.

OCR and multi-agent orchestration are conditional extensions, not mandatory just to increase feature count. Add them only after the current core has measurable behavior and clear operational value.

## Scope boundaries

- All records are synthetic; no real customer data or lender policy is used.
- The system organizes evidence and workflow. A human remains responsible for lending decisions.
- Docker packaging is local deployment practice; it does not make the app production-ready.
- No Auth0 or Azure account is connected, so production identity and hosted deployment have not been exercised. The project remains unsuitable for public exposure or real customer data.
