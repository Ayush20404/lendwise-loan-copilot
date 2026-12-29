# Lendwise portfolio guide

[Public demo](https://lendwise-ayush20404.azurewebsites.net/demo) · [Code](https://github.com/Ayush20404/lendwise-loan-copilot) · [Continuous integration](https://github.com/Ayush20404/lendwise-loan-copilot/actions/workflows/ci.yml)

## A 60-second demonstration

1. **0–10 seconds.** Open the replay. Northstar requests ₹48 lakh. The file lacks evidence, so the first checklist returns `needs_information`.
2. **10–25 seconds.** Show the [two-page statement](../sample-data/synthetic-business-bank-statement.pdf). Search finds invoice references on both pages. Run the same checklist after extraction to show the saved pass.
3. **25–40 seconds.** Ask for the closing balance. Point out that both pages mention it. Page 1 supports ₹16,94,000. Show the three tool calls and the citation.
4. **40–55 seconds.** Expand the draft memo. A reviewer requests a clarification and closes the resulting task. The activity log captures creation, request and completion.
5. **55–60 seconds.** Explain the boundary. The service organizes evidence for a reviewer. All decisions stay with people.

The replay uses saved outputs. To demonstrate live actions, sign into a local reviewer account, create a fresh synthetic case, run checks, attach the sample once, extract its text, rerun checks and use **Use review memo prompt**. Show how the same case appears to an auditor. Never share credentials or real files.

## CV entry

**Lendwise | SME Loan Operations Copilot**

TypeScript, Node.js, Next.js, Fastify, PostgreSQL, Ollama, Docker, Azure, Auth0, GitHub Actions

- Built and deployed a loan operations portfolio app with role-based access, PDF/OCR ingestion, page-level search, versioned policy checks and audited follow-ups.
- Implemented a local Qwen3 assistant with four read-only tools, a three-call limit and source-linked answers. Added a deterministic hosted mode for Azure Free.
- Automated 15 synthetic regression scenarios and a PostgreSQL restore drill in GitHub Actions. Verified restored table contents and PDF bytes.

Use the [demo](https://lendwise-ayush20404.azurewebsites.net/demo) and [repository](https://github.com/Ayush20404/lendwise-loan-copilot) as the two project links. Describe this as a student portfolio with synthetic data. Avoid claims about real underwriting accuracy, production traffic or time savings.

## Interview checkpoints

| Question | Start with |
| --- | --- |
| How does a request cross the browser and API boundary? | [Session handling](../apps/web/src/lib/session.ts) and [Fastify hooks](../apps/api/src/server.ts) |
| What stops a model from choosing another case? | [Tool validation](../apps/api/src/agent/reviewTools.ts) and the server-selected case ID |
| How do you handle a wrong model answer? | [Routing and fallback](../apps/api/src/agent/reviewAgent.ts) and the fabricated-amount test |
| How is data recovery checked? | [Isolated database suite](../scripts/portfolio-check.mjs) |
| What happens if a release fails readiness? | [Deployment script](../deploy/release-f1.sh) and [rollback tests](../scripts/test-release-f1.sh) |
