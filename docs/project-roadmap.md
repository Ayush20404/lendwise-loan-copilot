# Project roadmap and completion audit

## Live portfolio release

[Open Lendwise](https://lendwise-ayush20404.azurewebsites.net/login) · [Release and recovery guide](azure-deployment.md)

Azure App Service Linux F1 in Central India serves the web app over HTTPS. Fastify runs privately inside the same container. Neon Free stores the synthetic cases, document bytes and extracted evidence. Auth0 enforces role assignments. Hosted answers use read-only tools. Qwen generation runs in the local edition.

| Launch check | Observed result on release `dbca360` |
| --- | --- |
| Hosting | GitHub Actions published the container. Azure reported Free F1. The readiness endpoint returned HTTP 200 and the expected revision. |
| Sign-in | An unassigned Google identity was refused, then reached the dashboard after assignment. Reviewer and auditor login and logout worked. |
| Reviewer | Created Northstar Components Ltd, recorded the activity, attached a synthetic PDF and extracted text from both pages. The policy result changed from missing information to pass. |
| Evidence | The assistant reported INR 1,694,000 and linked page 1. The auditor found “invoice” on both pages, could inspect the trace and saw a read-only notice on the new case page. |
| Access | Signed-out writes returned 401. Cross-origin writes returned 403. Both temporary test users were signed out and their roles removed. |

### Deployment follow-up on 29 December 2026

The interrupted rollout resumed with the original site and database intact. The GitHub `production` environment permits only the `main` branch. A dedicated managed identity uses GitHub OIDC for releases, separate from the Auth0 sign-in used by people. [Run 4](https://github.com/Ayush20404/lendwise-loan-copilot/actions/runs/52466315949) updated Azure to `37d5960`. App Service still reported Free F1. All eight signed-out HTTP checks passed against that exact revision. The original interactive results above belong to the first release.

This remains a student portfolio with synthetic data. Remaining work includes a hosted restore exercise, broader automated evaluations, a recorded demo and operational controls before considering regulated data.

## Historical implementation estimate before launch

**Audit date:** 2026-12-28  
**Overall estimate:** about **90% of the agreed implementation roadmap is represented in code and local deployment artifacts; about 10% remains**.

The original estimate used phase weight × estimated completion. The table records the pre-launch assessment. Use the verified release checks above for current deployment status.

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
- Demo signed sessions and hosted Auth0 OIDC Authorization Code + PKCE protect the API and dashboard. Reviewers can make workflow changes. Auditors receive read-only API access.
- The main dashboard aggregates open tasks across cases.
- The auditor UI hides reviewer-only operations; the API independently denies those requests. Both Next.js and Fastify add baseline security headers.
- PostgreSQL migrations use an advisory lock across replicas; demo data seeding is disabled in production/OIDC mode.
- Local PostgreSQL custom-format backup/restore scripts and an architecture/operations runbook are available; dump files remain outside Git.
- CI builds the API, web and portfolio images. GitHub Actions publishes a commit-tagged portfolio image to GHCR. Azure runs this image on F1.

## Delivery sequence from here

1. **Full-stack containerization** — API, web, and PostgreSQL services, health-based startup, persistent local uploads, OCR runtime, and local Ollama host routing. Implemented; local container images should be rebuilt from the current source.
2. **Evaluation and observability** — a three-scenario synthetic baseline checks tools/facts/citations and reports latency/errors. Broader coverage, hosted metrics/alerts, and CI evaluation remain.
3. **Continuous integration and security basics** — Remote CI ran on GitHub. Dependency review, distributed rate limits and CSP remain.
4. **Deployment and portfolio** — Verify each deployment using the release guide. Practice rollback after the second release, exercise recovery against a disposable database, and record a walkthrough.

OCR and multi-agent orchestration are conditional extensions, not mandatory just to increase feature count. Add them only after the current core has measurable behavior and clear operational value.

## Scope boundaries

- All records are synthetic; no real customer data or lender policy is used.
- The system organizes evidence and workflow. A human remains responsible for lending decisions.
- Docker packaging is local deployment practice; it does not make the app production-ready.
- The hosted URL is public. Case access requires an assigned role. Keep real documents and financial data out of both editions.
