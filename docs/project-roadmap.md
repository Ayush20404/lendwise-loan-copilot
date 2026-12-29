# Lendwise portfolio release checklist

[Walkthrough](https://lendwise-ayush20404.azurewebsites.net/demo) · [Release guide](azure-deployment.md) · [CV notes](portfolio.md) · [Learning path](learning-roadmap.md)

This checklist tracks the seven original project areas for a student portfolio using fictional data. The earlier weighted estimate was a planning aid. Each row now links to code, a test or a demonstration. Commercial controls are tracked separately below.

| Area | Delivered for the portfolio | Evidence |
| --- | --- | --- |
| 1. Foundations | Git history, npm workspaces, TypeScript, architecture and guided exercises | [Architecture](architecture.md) and [lessons](learning-roadmap.md) |
| 2. REST and case domain | Authenticated case intake and lookup, validation, role enforcement and API limits | [API reference](api.md) and [routes](../apps/api/src/server.ts) |
| 3. Persistence | PostgreSQL migrations, sample cases, transactional audit writes, document storage and tested recovery | [Repository](../apps/api/src/loan-cases/repository.ts) and [runbook](local-operations.md) |
| 4. Reviewer experience | Next.js dashboard, case pages, document upload, bounded OCR, highlighted search and cited sources | [Case workspace](../apps/web/src/app/cases) |
| 5. Agent and policy | Versioned rules, four scoped read-only tools, local Qwen3, balance checks, draft review memo, source traces and fallback behavior | [Agent](../apps/api/src/agent/reviewAgent.ts) and [evaluation](agent-evaluation.md) |
| 6. Review and automation | Auth0 OIDC with PKCE, reviewer and auditor roles, notes, escalations, follow-up queue and audited completion | [Identity](../deploy/auth0/post-login.js) and [tests](../scripts/portfolio-check.mjs) |
| 7. Delivery and presentation | Docker, remote CI, GHCR, Azure F1, signed-out checks, rollback simulation, API metrics, public recorded replay and CV guide | [CI](https://github.com/Ayush20404/lendwise-loan-copilot/actions/runs/52470779671) and [deployments](https://github.com/Ayush20404/lendwise-loan-copilot/actions/workflows/deploy-azure.yml) |

## Verification record

- **Live release.** [Image publication](https://github.com/Ayush20404/lendwise-loan-copilot/actions/runs/52470937301) and [Azure deployment](https://github.com/Ayush20404/lendwise-loan-copilot/actions/runs/52533044600) succeeded for `f6ed3ad`. All ten HTTP checks passed against that exact revision. The public replay returned 200, protected pages redirected to sign-in, and unauthorized and cross-origin case submissions returned 401 and 403 respectively.

- **Hosted identity.** On the initial release, an unassigned identity was refused. A user assigned the reviewer role could enter the workspace. Both temporary roles were tested, signed out and removed. The reviewer created a case and extracted a two-page statement. The auditor could read evidence and traces. The policy changed from missing information to pass.
- **Agent and CI.** Revision `f6ed3ad` passed 15 deterministic scenarios on GitHub plus API, storage, role and telemetry assertions. Six simulated release cases covered spending protection and rollback. The runtime dependency audit reported zero known vulnerabilities at that run.
- **Local model.** The extended suite passed all 16 scenarios. Qwen3 answered the case-fields question directly in 86.6 seconds in the final run. Other trials exposed a rejected model answer and a timeout under load. See [evaluation limits](agent-evaluation.md).
- **Recovery.** CI restored 41 rows across eight tables into a disposable database. The extended local run restored 42 rows including the extra model trace. Both compared the statement bytes. A one-hour Neon Free branch restored the hosted database to an earlier timestamp on 29 December 2026. Neon's schema comparison reported no differences from production. A browser connection error prevented independent row-count checks on that copy. Production was left intact.
- **Monitoring.** Open API health from the signed-in dashboard to inspect latency, server errors, denied requests and rate limits. Alerts are displayed in the application. No background polling or paid monitoring service is configured.

## Limits before use with real customer data

The portfolio is a demonstration of a single-tenant workflow. The underlying demo checks are fictional. Approval, decline and eligibility decisions remain outside the assistant.

A commercial implementation would need a separate requirements and risk review. Open engineering areas include pagination and case editing, durable jobs for OCR and model work, malware scanning, retention rules, distributed session and rate-limit controls, MFA and identity lifecycle policy, external notifications, configurable service targets and independent recovery validation on production infrastructure. Those capabilities are outside this free student deployment. See [security notes](ci-security.md).
