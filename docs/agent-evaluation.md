# Agent evaluation and recovery

## Isolated release suite

Start Docker and install locked dependencies with `npm ci`. Run `npm run check:portfolio`. The suite starts a PostgreSQL 17 container on a random loopback port, uses temporary accounts and applies migrations twice. It ignores the caller's database URL.

| Group | Deterministic scenarios |
| --- | --- |
| Case and policy | Case summary, absent snapshot, incomplete snapshot, saved pass |
| Evidence | Missing document, isolation across cases, absent fact, opening balance, closing balance, too many matching pages, conflicting amounts |
| Assistant behavior | Decision request, ambiguous question, draft memo, fabricated amount from a stub model |

Assertions cover tool order, required facts, abstention and comparison of cited amounts with source text. Most tests invoke the agent service directly. One answer is checked through the authenticated HTTP route. The suite also checks roles, alerts and task idempotency. Saved replay content must exactly match the synthetic workflow.

The final step creates a custom-format PostgreSQL dump and restores it into a separate empty database. It compares every public table row as JSON and checks the PDF bytes independently. This covers the hosted storage layout. Local Docker upload files need a separate volume backup.

Use `npm run check:portfolio -- --ollama --report` to add a sixteenth scenario through the local Ollama service with `qwen3:4b`. The ignored report at `eval/last-run.json` distinguishes generation from the case record fallback. A fallback verifies the application result while revealing a model limitation. The p95 combines different tasks and cannot predict customer traffic or general model accuracy.

## Baseline on an existing case

The `eval/agent-suite.json` file defines a small, repeatable baseline for the local case-review agent. Each runnable scenario calls the same REST endpoint used by the dashboard and checks that the answer is present, required read-only tools ran, and document answers cite a returned filename and page.

## Run it

Start the Docker Compose services and keep Ollama running on the host with the configured local model available. The API service must be able to reach Ollama at its configured `OLLAMA_BASE_URL`; Docker Compose defaults to `http://host.docker.internal:11434`. The script defaults to the Docker API on port 4001:

```powershell
npm run eval:agent
```

To use another API port or case:

```powershell
npm run eval:agent -- --base-url http://127.0.0.1:4000
$env:EVAL_CASE_ID = "LC-2026-001"
npm run eval:agent
```

To save a machine-readable report:

```powershell
npm run eval:agent -- --json-out docs/agent-evaluation-local.json
```

The policy scenario is skipped when the case has no saved policy snapshot. The document citation scenario is skipped when no text-extracted PDF is attached. Attach and extract the synthetic sample bank statement to enable that scenario. Skipped scenarios are reported separately from failures. A model/API connectivity issue is reported as an error instead of being treated as an evaluation failure.

## What the score means

- A scenario passes when the endpoint returns an answer containing its small set of expected facts and every expected tool appears in its trace.
- The document scenario additionally requires the answer to cite a filename and page returned by the search tool.
- Mean and nearest-rank p95 latency are reported for completed scenarios. A small local sample is directional and is not a service-level claim.
- An HTTP or model error is reported as an error and makes the run exit nonzero. A run also exits nonzero if no scenario could run.

Evaluation calls are stored by the existing agent-run history endpoint and database table, just like dashboard requests. Use synthetic data only. This baseline does not grade answer meaning, decide creditworthiness, or measure approval outcomes. Its small suite is intended to grow with curated expected answers and regression checks.

## First local baseline

The first run completed **3 passed, 0 failed, 0 skipped**. Mean latency was **22,376 ms** and nearest-rank p95 was **67,062 ms**. The summary question used Ollama and took about 67 seconds; the sample policy summary reads a saved structured snapshot, and the closing-balance case reads extracted page text, so those two checks do not measure generation speed. This is a tiny synthetic baseline, not a service-level target.
