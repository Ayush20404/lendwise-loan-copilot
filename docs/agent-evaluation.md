# Local agent evaluation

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
