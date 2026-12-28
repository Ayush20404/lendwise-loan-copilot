import "dotenv/config";
import { readFile, writeFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import process from "node:process";

const defaultBaseUrl = process.env.EVAL_API_BASE_URL ?? "http://127.0.0.1:4001";
const caseId = process.env.EVAL_CASE_ID;
const suitePath = new URL("../eval/agent-suite.json", import.meta.url);

function parseArguments(args) {
  const options = { baseUrl: defaultBaseUrl, outputPath: null };
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--base-url" && args[index + 1]) options.baseUrl = args[++index];
    else if (argument === "--json-out" && args[index + 1]) options.outputPath = args[++index];
    else if (argument === "--help") options.help = true;
    else throw new Error(`Unknown or incomplete argument: ${argument}`);
  }
  options.baseUrl = options.baseUrl.replace(/\/+$/, "");
  return options;
}

async function getJson(url, authorization) {
  let response;
  try {
    response = await fetch(url, {
      headers: authorization ? { Authorization: authorization } : {},
      signal: AbortSignal.timeout(10_000)
    });
  } catch {
    throw new Error(`Could not reach the API at ${url}. Start the API service and confirm the selected port.`);
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}${body?.error ? `: ${body.error}` : ""}`);
  return body;
}

async function postJson(url, body, authorization) {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(authorization ? { Authorization: authorization } : {})
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(150_000)
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}${payload?.error ? `: ${payload.error}` : ""}`);
  return payload?.data;
}

function percentile(values, percentileValue) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.ceil(percentileValue * sorted.length) - 1];
}

function checkScenario(scenario, data) {
  const failures = [];
  if (typeof data?.answer !== "string" || data.answer.trim().length < 2) failures.push("answer is empty");

  const normalizedAnswer = typeof data?.answer === "string" ? data.answer.toLowerCase().replace(/[^a-z0-9]/g, "") : "";
  for (const expectedText of scenario.expectedAnswerIncludes ?? []) {
    const normalizedExpected = expectedText.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!normalizedAnswer.includes(normalizedExpected)) failures.push(`answer is missing expected fact: ${expectedText}`);
  }

  const toolNames = Array.isArray(data?.toolCalls)
    ? data.toolCalls.map((call) => call?.toolName).filter((name) => typeof name === "string")
    : [];
  for (const expectedTool of scenario.expectedTools) {
    if (!toolNames.includes(expectedTool)) failures.push(`expected tool ${expectedTool} was not called`);
  }

  if (scenario.requiresCitation) {
    const sources = Array.isArray(data?.sources) ? data.sources : [];
    const citedSource = sources.find((source) =>
      typeof source?.fileName === "string" && data.answer.includes(source.fileName) &&
      typeof source?.pageNumber === "number" && new RegExp(`\\bpage\\s+${source.pageNumber}\\b`, "i").test(data.answer)
    );
    if (!citedSource) failures.push("answer does not cite a returned source filename and page number");
  }

  return failures;
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  if (options.help) {
    console.info("Usage: npm run eval:agent -- [--base-url URL] [--json-out FILE]");
    console.info("Optional environment variables: EVAL_API_BASE_URL, EVAL_CASE_ID");
    return;
  }

  const suite = JSON.parse(await readFile(suitePath, "utf8"));
  const targetCaseId = caseId ?? suite.caseId;
  const caseUrl = `${options.baseUrl}/api/v1/loan-cases/${encodeURIComponent(targetCaseId)}`;
  const username = process.env.EVAL_USERNAME ?? process.env.DEMO_REVIEWER_USERNAME;
  const password = process.env.EVAL_PASSWORD ?? process.env.DEMO_REVIEWER_PASSWORD;
  if (!username || !password) throw new Error("Set DEMO_REVIEWER_USERNAME and DEMO_REVIEWER_PASSWORD in .env before running evaluation.");

  let loginResponse;
  try {
    loginResponse = await fetch(`${options.baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
      signal: AbortSignal.timeout(10_000)
    });
  } catch {
    throw new Error(`Could not reach the API at ${options.baseUrl}. Start the API service and confirm the selected port.`);
  }
  const loginPayload = await loginResponse.json().catch(() => null);
  if (!loginResponse.ok || typeof loginPayload?.data?.token !== "string") {
    throw new Error(loginPayload?.error ?? "API sign-in failed. Check the local demo credentials.");
  }
  const authorization = `Bearer ${loginPayload.data.token}`;

  const [caseResponse, policyResponse] = await Promise.all([
    getJson(caseUrl, authorization),
    getJson(`${caseUrl}/policy-checks/latest`, authorization)
  ]);
  const hasPolicySnapshot = Boolean(policyResponse?.data);
  const hasExtractedPdf = Array.isArray(caseResponse?.data?.documents) && caseResponse.data.documents.some((document) =>
    document.contentType === "application/pdf" && ["text_extracted", "ocr_extracted"].includes(document.processingStatus) && document.pageCount > 0
  );

  const results = [];
  for (const scenario of suite.scenarios) {
    const prerequisiteAvailable = scenario.requires === "policySnapshot"
      ? hasPolicySnapshot
      : scenario.requires === "extractedPdf"
        ? hasExtractedPdf
        : true;
    if (!prerequisiteAvailable) {
      results.push({ id: scenario.id, status: "skipped", reason: `prerequisite unavailable: ${scenario.requires}` });
      continue;
    }

    const startedAt = performance.now();
    try {
      const data = await postJson(`${caseUrl}/agent/review`, { question: scenario.question }, authorization);
      const latencyMs = Math.round(performance.now() - startedAt);
      const failures = checkScenario(scenario, data);
      results.push({
        id: scenario.id,
        status: failures.length === 0 ? "passed" : "failed",
        latencyMs,
        expectedTools: scenario.expectedTools,
        observedTools: Array.isArray(data?.toolCalls) ? data.toolCalls.map((call) => call.toolName) : [],
        sourceCount: Array.isArray(data?.sources) ? data.sources.length : 0,
        failures
      });
    } catch (error) {
      results.push({
        id: scenario.id,
        status: "error",
        latencyMs: Math.round(performance.now() - startedAt),
        error: error instanceof Error ? error.message : "Unknown evaluation error"
      });
    }
  }

  const completed = results.filter((result) => result.status === "passed" || result.status === "failed" || result.status === "error");
  const latencies = completed.map((result) => result.latencyMs).filter(Number.isFinite);
  const summary = {
    suite: "agent-review-baseline",
    caseId: targetCaseId,
    baseUrl: options.baseUrl,
    generatedAt: new Date().toISOString(),
    total: results.length,
    passed: results.filter((result) => result.status === "passed").length,
    failed: results.filter((result) => result.status === "failed" || result.status === "error").length,
    skipped: results.filter((result) => result.status === "skipped").length,
    latencyMs: {
      mean: latencies.length ? Math.round(latencies.reduce((sum, value) => sum + value, 0) / latencies.length) : null,
      p95: percentile(latencies, 0.95)
    },
    results
  };

  console.info(`Agent evaluation for ${targetCaseId}: ${summary.passed} passed, ${summary.failed} failed, ${summary.skipped} skipped`);
  for (const result of results) {
    const detail = result.status === "passed" || result.status === "failed"
      ? `${result.latencyMs} ms; tools: ${result.observedTools.join(", ") || "none"}${result.failures.length ? `; ${result.failures.join("; ")}` : ""}`
      : result.reason ?? result.error;
    console.info(`- ${result.status.toUpperCase()} ${result.id}: ${detail}`);
  }
  console.info(`Latency mean: ${summary.latencyMs.mean ?? "n/a"} ms; p95: ${summary.latencyMs.p95 ?? "n/a"} ms`);

  if (options.outputPath) {
    await writeFile(options.outputPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
    console.info(`JSON report written to ${options.outputPath}`);
  }

  if (summary.failed > 0 || summary.passed === 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`Evaluation could not start: ${error instanceof Error ? error.message : "Unknown error"}`);
  process.exitCode = 1;
});
