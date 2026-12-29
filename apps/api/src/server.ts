import Fastify from "fastify";
import { observe, snapshot } from "./operations.js";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import { createWriteStream } from "node:fs";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, open, rm, stat, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { tmpdir } from "node:os";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { pool } from "./db/pool.js";
import { databaseUploads, readStoredDocument, removeStoredDocument, storeDocumentFile, uploadsDirectory, usesRemoteDocumentStorage } from "./documents/storage.js";
import { evaluatePolicyChecks } from "./policy/loanReview.js";
import { runReviewAgent } from "./agent/reviewAgent.js";
import {
  assertAuthenticationConfiguration,
  authenticateDemoUser,
  createSessionToken,
  verifySessionToken,
  type SessionUser
} from "./auth/session.js";
import {
  createCaseDocument,
  createLoanCaseWithAudit,
  createCaseReviewActivity,
  completeCaseFollowUpTask,
  createPolicyReviewRun,
  getLatestPolicyReviewRun,
  getCaseDocument,
  getLoanCaseById,
  listCaseDocuments,
  listAgentReviewRuns,
  listCaseReviewActivities,
  listCaseFollowUpTasks,
  listOpenFollowUpQueue,
  listLoanCases,
  listDocumentPages,
  searchCaseEvidence,
  replaceDocumentPages,
  type CaseDocument,
  type CaseReviewActivityAction,
  type LoanCase,
  type StoredCaseDocument
} from "./loan-cases/repository.js";

export const app = Fastify({ logger: process.env.NODE_ENV === "test" ? false : {
  serializers: { req: request => ({ method: request.method, route: request.routeOptions?.url }) }
} });
app.addHook("onResponse", async (request, reply) => {
  observe(request.routeOptions.url ?? "", reply.statusCode, reply.elapsedTime);
  if (reply.statusCode >= 500 || reply.elapsedTime >= 5000) {
    request.log.warn({ route: request.routeOptions.url, status: reply.statusCode,
      latencyMs: Math.round(reply.elapsedTime) }, "Service attention required");
  }
});
assertAuthenticationConfiguration();
const maximumFileSize = 10 * 1024 * 1024;
const executeFile = promisify(execFile);
const globalRateLimit = { max: 120, timeWindow: "1 minute" } as const;
const expensiveRouteRateLimit = { max: 5, timeWindow: "1 minute" } as const;
const uploadRouteRateLimit = { max: 10, timeWindow: "1 minute" } as const;
const acceptedTypes = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png"
} as const;

app.addHook("onSend", async (_request, reply, payload) => {
  reply.header("X-Content-Type-Options", "nosniff");
  reply.header("X-Frame-Options", "DENY");
  reply.header("Referrer-Policy", "strict-origin-when-cross-origin");
  reply.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  return payload;
});

await app.register(rateLimit, globalRateLimit);
app.decorateRequest("sessionUser", null);
app.addHook("preHandler", async (request, reply) => {
  const path = request.url.split("?", 1)[0];
  if (path === "/health" || path === "/health/ready" || path === "/api/v1/auth/login") return;

  const authorization = request.headers.authorization;
  const token = authorization?.startsWith("Bearer ") ? authorization.slice("Bearer ".length) : "";
  const sessionUser = token ? verifySessionToken(token) : null;
  if (!sessionUser) {
    return reply.code(401).send({ error: "A valid authenticated session is required." });
  }
  request.sessionUser = sessionUser;
});

function isReviewer(request: { sessionUser: SessionUser | null }): boolean {
  return request.sessionUser?.role === "reviewer";
}

async function matchesFileSignature(filePath: string, contentType: keyof typeof acceptedTypes) {
  const handle = await open(filePath, "r");
  try {
    const signature = Buffer.alloc(8);
    const { bytesRead } = await handle.read(signature, 0, signature.length, 0);
    if (contentType === "application/pdf") return bytesRead >= 5 && signature.subarray(0, 5).toString() === "%PDF-";
    if (contentType === "image/png") return bytesRead === 8 && signature.equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    return bytesRead >= 3 && signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff;
  } finally {
    await handle.close();
  }
}

async function runOcr(imagePath: string): Promise<string> {
  const { stdout } = await executeFile("tesseract", [imagePath, "stdout", "--oem", "1", "--psm", "3", "-l", process.env.OCR_LANGUAGE ?? "eng"], {
    encoding: "utf8",
    maxBuffer: 2 * 1024 * 1024,
    timeout: 15_000
  });
  return stdout.replace(/\s+/g, " ").trim();
}

async function runPdfPageOcr(pdfPath: string, pageNumber: number, workDirectory: string): Promise<string> {
  const outputPrefix = join(workDirectory, `page-${pageNumber}`);
  await executeFile("pdftoppm", ["-f", String(pageNumber), "-l", String(pageNumber), "-singlefile", "-scale-to", "1800", "-png", pdfPath, outputPrefix], {
    encoding: "utf8",
    maxBuffer: 1024 * 1024,
    timeout: 15_000
  });
  return runOcr(`${outputPrefix}.png`);
}

await app.register(multipart, {
  limits: { fileSize: maximumFileSize, files: 1, fields: 0 }
});

app.get("/health", { config: { rateLimit: false } }, async () => ({ status: "ok", service: "loan-copilot-api" }));

interface LoanCaseListResponse {
  data: LoanCase[];
  meta: {
    total: number;
    generatedAt: string;
  };
}

interface ServiceUnavailableResponse {
  error: string;
}

app.get("/health/ready", { config: { rateLimit: false } }, async (_request, reply) => {
  try {
    await pool.query("SELECT 1");
    return { status: "ok", database: "connected" };
  } catch {
    return reply.code(503).send({ status: "unavailable", database: "disconnected" });
  }
});

app.post<{ Body: { username?: unknown; password?: unknown } }>(
  "/api/v1/auth/login",
  { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
  async (request, reply) => {
    if ((process.env.AUTH_MODE ?? "demo") !== "demo") {
      return reply.code(404).send({ error: "Password sign-in is disabled. Use organization sign-in." });
    }
    const username = request.body?.username;
    const password = request.body?.password;
    if (typeof username !== "string" || username.length > 120 || typeof password !== "string" || password.length > 512) {
      return reply.code(400).send({ error: "Enter a valid username and password." });
    }
    const user = authenticateDemoUser(username, password);
    if (!user) return reply.code(401).send({ error: "The username or password is incorrect." });
    return { data: { ...createSessionToken(user), user } };
  }
);

app.get("/api/v1/auth/session", async (request) => ({ data: { user: request.sessionUser } }));

app.get("/api/v1/operations", async (_request, reply) => {
  reply.header("Cache-Control", "no-store");
  return { data: snapshot() };
});

app.addHook("onClose", async () => pool.end());

app.get<{ Params: { caseId: string }; Reply: { data: LoanCase & { documents: CaseDocument[] } } | ServiceUnavailableResponse | { error: string } }>(
  "/api/v1/loan-cases/:caseId",
  async (request, reply) => {
    try {
      const loanCase = await getLoanCaseById(request.params.caseId);
      if (!loanCase) return reply.code(404).send({ error: "Loan case not found." });
      const documents = await listCaseDocuments(loanCase.id);
      return { data: { ...loanCase, documents } };
    } catch (error) {
      app.log.error(error, "Failed to query loan case details");
      return reply.code(503).send({ error: "Loan case data is temporarily unavailable." });
    }
  }
);

app.post<{ Params: { caseId: string }; Reply: { data: CaseDocument } | { error: string } }>(
  "/api/v1/loan-cases/:caseId/documents",
  { config: { rateLimit: uploadRouteRateLimit } },
  async (request, reply) => {
    if (!isReviewer(request)) return reply.code(403).send({ error: "This action requires the reviewer role." });
    const loanCase = await getLoanCaseById(request.params.caseId).catch((error) => {
      app.log.error(error, "Failed to find loan case before document upload");
      return undefined;
    });
    if (loanCase === undefined) return reply.code(503).send({ error: "Loan case data is temporarily unavailable." });
    if (!loanCase) return reply.code(404).send({ error: "Loan case not found." });

    let upload;
    try {
      upload = await request.file();
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === "FST_REQ_FILE_TOO_LARGE") {
        return reply.code(413).send({ error: "Files must be 10 MB or smaller." });
      }
      app.log.warn(error, "Could not parse uploaded document");
      return reply.code(400).send({ error: "Choose one PDF, JPEG, or PNG file." });
    }
    if (!upload) return reply.code(400).send({ error: "Choose one PDF, JPEG, or PNG file." });

    const contentType = upload.mimetype as keyof typeof acceptedTypes;
    const extension = acceptedTypes[contentType];
    if (!extension) {
      upload.file.resume();
      return reply.code(415).send({ error: "Only PDF, JPEG, and PNG files are accepted." });
    }

    const documentId = randomUUID();
    const storageName = `${documentId}.${extension}`;
    const filePath = join(uploadsDirectory, storageName);
    const fileName = basename(upload.filename).replace(/[\x00-\x1f\x7f]/g, "").slice(0, 255) || `document.${extension}`;

    try {
      await mkdir(uploadsDirectory, { recursive: true });
      await pipeline(upload.file, createWriteStream(filePath, { flags: "wx" }));
      if (upload.file.truncated) {
        await rm(filePath, { force: true });
        return reply.code(413).send({ error: "Files must be 10 MB or smaller." });
      }

      const sizeBytes = (await stat(filePath)).size;
      if (sizeBytes === 0) {
        await rm(filePath, { force: true });
        return reply.code(400).send({ error: "The selected file is empty." });
      }
      if (!(await matchesFileSignature(filePath, contentType))) {
        await rm(filePath, { force: true });
        return reply.code(415).send({ error: "The file contents do not match its PDF, JPEG, or PNG type." });
      }

      await storeDocumentFile(filePath, storageName, contentType);

      const document: StoredCaseDocument = await createCaseDocument({
        id: documentId,
        caseId: loanCase.id,
        fileName,
        storageName,
        contentType,
        sizeBytes,
        ...(databaseUploads ? { fileBytes: await readFile(filePath) } : {})
      });
      if (usesRemoteDocumentStorage()) await rm(filePath, { force: true }).catch((error) => {
        app.log.warn(error, "Temporary upload file could not be removed");
      });
      return reply.code(201).send({
        data: {
          id: document.id,
          fileName: document.fileName,
          contentType: document.contentType,
          sizeBytes: document.sizeBytes,
          uploadedAt: document.uploadedAt,
          processingStatus: document.processingStatus,
          pageCount: document.pageCount
        }
      });
    } catch (error) {
      await rm(filePath, { force: true });
      if (usesRemoteDocumentStorage()) await removeStoredDocument(storageName).catch(() => undefined);
      app.log.error(error, "Failed to store uploaded document");
      return reply.code(503).send({ error: "The document could not be stored. Try again." });
    }
  }
);

app.get<{ Params: { caseId: string; documentId: string } }>(
  "/api/v1/loan-cases/:caseId/documents/:documentId/content",
  async (request, reply) => {
    try {
      const document = await getCaseDocument(request.params.caseId, request.params.documentId);
      if (!document) return reply.code(404).send({ error: "Document not found." });

      return reply
        .type(document.contentType)
        .header("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(document.fileName)}`)
        .send(await readStoredDocument(document.storageName));
    } catch (error) {
      app.log.error(error, "Failed to retrieve case document");
      return reply.code(503).send({ error: "The document could not be retrieved." });
    }
  }
);

app.get<{ Params: { caseId: string }; Querystring: { q?: string } }>(
  "/api/v1/loan-cases/:caseId/evidence",
  async (request, reply) => {
    const query = request.query.q?.trim() ?? "";
    if (query.length < 2 || query.length > 200) {
      return reply.code(400).send({ error: "Search text must be between 2 and 200 characters." });
    }
    try {
      const loanCase = await getLoanCaseById(request.params.caseId);
      if (!loanCase) return reply.code(404).send({ error: "Loan case not found." });
      const results = await searchCaseEvidence(loanCase.id, query);
      return { data: results, meta: { query, total: results.length } };
    } catch (error) {
      app.log.error(error, "Failed to search case evidence");
      return reply.code(503).send({ error: "Case evidence search is temporarily unavailable." });
    }
  }
);

app.get<{ Params: { caseId: string } }>(
  "/api/v1/loan-cases/:caseId/policy-checks/latest",
  async (request, reply) => {
    try {
      const loanCase = await getLoanCaseById(request.params.caseId);
      if (!loanCase) return reply.code(404).send({ error: "Loan case not found." });
      return { data: await getLatestPolicyReviewRun(loanCase.id) };
    } catch (error) {
      app.log.error(error, "Failed to load the latest policy review run");
      return reply.code(503).send({ error: "Policy review history is temporarily unavailable." });
    }
  }
);

app.post<{ Params: { caseId: string } }>(
  "/api/v1/loan-cases/:caseId/policy-checks/run",
  { config: { rateLimit: expensiveRouteRateLimit } },
  async (request, reply) => {
    if (!isReviewer(request)) return reply.code(403).send({ error: "This action requires the reviewer role." });
    try {
      const loanCase = await getLoanCaseById(request.params.caseId);
      if (!loanCase) return reply.code(404).send({ error: "Loan case not found." });
      const documents = await listCaseDocuments(loanCase.id);
      const result = evaluatePolicyChecks(loanCase, documents);
      const data = await createPolicyReviewRun({
        id: randomUUID(),
        caseId: loanCase.id,
        policyVersion: result.policyVersion,
        overallStatus: result.overallStatus,
        findings: result.findings
      });
      return reply.code(201).send({ data });
    } catch (error) {
      app.log.error(error, "Failed to evaluate sample policy checks");
      return reply.code(503).send({ error: "Policy checks are temporarily unavailable." });
    }
  }
);

app.post<{ Params: { caseId: string }; Body: { question?: unknown } }>(
  "/api/v1/loan-cases/:caseId/agent/review",
  { config: { rateLimit: expensiveRouteRateLimit } },
  async (request, reply) => {
    if (!isReviewer(request)) return reply.code(403).send({ error: "This action requires the reviewer role." });
    const questionValue = request.body?.question;
    if (typeof questionValue !== "string" || questionValue.trim().length < 2 || questionValue.trim().length > 1200) {
      return reply.code(400).send({ error: "Question must be between 2 and 1,200 characters." });
    }
    const question = questionValue.trim();
    try {
      const loanCase = await getLoanCaseById(request.params.caseId);
      if (!loanCase) return reply.code(404).send({ error: "Loan case not found." });
      const data = await runReviewAgent(loanCase.id, question);
      return reply.code(201).send({ data });
    } catch (error) {
      app.log.error(error, "Case review agent request failed");
      const message = error instanceof Error && error.message.includes("local model")
        ? error.message
        : "The local case review agent could not complete this request.";
      return reply.code(503).send({ error: message });
    }
  }
);

app.get<{ Params: { caseId: string } }>(
  "/api/v1/loan-cases/:caseId/agent/runs",
  async (request, reply) => {
    try {
      const loanCase = await getLoanCaseById(request.params.caseId);
      if (!loanCase) return reply.code(404).send({ error: "Loan case not found." });
      return { data: await listAgentReviewRuns(loanCase.id, 5) };
    } catch (error) {
      app.log.error(error, "Failed to load recent case agent runs");
      return reply.code(503).send({ error: "Recent agent runs are temporarily unavailable." });
    }
  }
);

const reviewActivityActions = ["note_added", "information_requested", "escalated"] as const;

app.get("/api/v1/follow-up-tasks", async (_request, reply) => {
  try {
    const data = await listOpenFollowUpQueue(100);
    return { data, meta: { total: data.length, generatedAt: new Date().toISOString() } };
  } catch (error) {
    app.log.error(error, "Failed to load operations follow-up queue");
    return reply.code(503).send({ error: "The operations follow-up queue is temporarily unavailable." });
  }
});

app.get<{ Params: { caseId: string } }>(
  "/api/v1/loan-cases/:caseId/activities",
  async (request, reply) => {
    try {
      const loanCase = await getLoanCaseById(request.params.caseId);
      if (!loanCase) return reply.code(404).send({ error: "Loan case not found." });
      return { data: await listCaseReviewActivities(loanCase.id, 50) };
    } catch (error) {
      app.log.error(error, "Failed to load case review activity");
      return reply.code(503).send({ error: "Case review activity is temporarily unavailable." });
    }
  }
);

app.post<{ Params: { caseId: string }; Body: { action?: unknown; note?: unknown } }>(
  "/api/v1/loan-cases/:caseId/activities",
  async (request, reply) => {
    if (!isReviewer(request)) return reply.code(403).send({ error: "This action requires the reviewer role." });
    const action = request.body?.action;
    const noteValue = request.body?.note;
    if (typeof action !== "string" || !reviewActivityActions.includes(action as (typeof reviewActivityActions)[number])) {
      return reply.code(400).send({ error: "Choose a note, information request, or escalation activity." });
    }
    if (typeof noteValue !== "string" || noteValue.trim().length < 2 || noteValue.trim().length > 2000) {
      return reply.code(400).send({ error: "Activity details must be between 2 and 2,000 characters." });
    }
    try {
      const loanCase = await getLoanCaseById(request.params.caseId);
      if (!loanCase) return reply.code(404).send({ error: "Loan case not found." });
      const created = await createCaseReviewActivity({
        id: randomUUID(),
        taskId: randomUUID(),
        caseId: loanCase.id,
        actorId: request.sessionUser!.id,
        actorName: request.sessionUser!.displayName,
        action: action as CaseReviewActivityAction,
        note: noteValue.trim()
      });
      return reply.code(201).send({
        data: created.activity,
        automation: created.followUpTask ? { createdTask: created.followUpTask } : null
      });
    } catch (error) {
      app.log.error(error, "Failed to record case review activity");
      return reply.code(503).send({ error: "The activity could not be saved. Try again." });
    }
  }
);

app.get<{ Params: { caseId: string } }>(
  "/api/v1/loan-cases/:caseId/follow-up-tasks",
  async (request, reply) => {
    try {
      const loanCase = await getLoanCaseById(request.params.caseId);
      if (!loanCase) return reply.code(404).send({ error: "Loan case not found." });
      return { data: await listCaseFollowUpTasks(loanCase.id, 50) };
    } catch (error) {
      app.log.error(error, "Failed to load case follow-up tasks");
      return reply.code(503).send({ error: "Case follow-up tasks are temporarily unavailable." });
    }
  }
);

app.post<{ Params: { caseId: string; taskId: string } }>(
  "/api/v1/loan-cases/:caseId/follow-up-tasks/:taskId/complete",
  async (request, reply) => {
    if (!isReviewer(request)) return reply.code(403).send({ error: "This action requires the reviewer role." });
    if (!/^[0-9a-f-]{36}$/i.test(request.params.taskId)) {
      return reply.code(400).send({ error: "A valid follow-up task ID is required." });
    }
    try {
      const loanCase = await getLoanCaseById(request.params.caseId);
      if (!loanCase) return reply.code(404).send({ error: "Loan case not found." });
      const result = await completeCaseFollowUpTask({
        taskId: request.params.taskId,
        activityId: randomUUID(),
        caseId: loanCase.id,
        actorId: request.sessionUser!.id,
        actorName: request.sessionUser!.displayName
      });
      if (!result) return reply.code(404).send({ error: "Follow-up task not found." });
      return { data: result.task, auditActivity: result.activity };
    } catch (error) {
      app.log.error(error, "Failed to complete case follow-up task");
      return reply.code(503).send({ error: "The follow-up task could not be completed." });
    }
  }
);

app.post<{ Params: { caseId: string; documentId: string } }>(
  "/api/v1/loan-cases/:caseId/documents/:documentId/extract",
  { config: { rateLimit: expensiveRouteRateLimit } },
  async (request, reply) => {
    if (!isReviewer(request)) return reply.code(403).send({ error: "This action requires the reviewer role." });
    let document: StoredCaseDocument | null;
    try {
      document = await getCaseDocument(request.params.caseId, request.params.documentId);
    } catch (error) {
      app.log.error(error, "Failed to find document for extraction");
      return reply.code(503).send({ error: "Document data is temporarily unavailable." });
    }
    if (!document) return reply.code(404).send({ error: "Document not found." });

    let loadingTask: ReturnType<typeof getDocument> | undefined;
    let workDirectory: string | undefined;
    try {
      const bytes = await readStoredDocument(document.storageName);
      const pages: { pageNumber: number; text: string }[] = [];
      let ocrPages = 0;
      if (document.contentType === "application/pdf") {
        loadingTask = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, disableFontFace: true });
        const pdf = await loadingTask.promise;
        if (pdf.numPages > 100) {
          await replaceDocumentPages(document.id, [], "failed", "PDFs are limited to 100 pages for this demo.");
          return reply.code(413).send({ error: "PDFs are limited to 100 pages for this demo." });
        }
        workDirectory = await mkdtemp(join(tmpdir(), "loan-copilot-ocr-"));
        const pdfPath = join(workDirectory, "source.pdf");
        await writeFile(pdfPath, bytes);
        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
          const page = await pdf.getPage(pageNumber);
          const textContent = await page.getTextContent();
          let text = textContent.items.map((item) => ("str" in item ? item.str : "")).join(" ").replace(/\s+/g, " ").trim();
          page.cleanup();
          if (!text) {
            ocrPages += 1;
            if (ocrPages > 10) {
              await replaceDocumentPages(document.id, [], "failed", "OCR is limited to 10 scanned pages per document.");
              return reply.code(413).send({ error: "OCR is limited to 10 scanned pages per document. Split the file and retry the relevant pages." });
            }
            text = await runPdfPageOcr(pdfPath, pageNumber, workDirectory);
          }
          pages.push({ pageNumber, text });
        }
      } else {
        workDirectory = await mkdtemp(join(tmpdir(), "loan-copilot-ocr-"));
        const extension = document.contentType === "image/png" ? "png" : "jpg";
        const imagePath = join(workDirectory, `source.${extension}`);
        await writeFile(imagePath, bytes);
        pages.push({ pageNumber: 1, text: await runOcr(imagePath) });
        ocrPages = 1;
      }

      const pagesWithText = pages.filter((page) => page.text.length > 0).length;
      const processingStatus = pagesWithText === 0 ? "no_text" : ocrPages > 0 ? "ocr_extracted" : "text_extracted";
      await replaceDocumentPages(document.id, pages, processingStatus);
      return {
        data: {
          documentId: document.id,
          processingStatus,
          pageCount: pages.length,
          pagesWithText,
          ocrPages
        }
      };
    } catch (error) {
      app.log.error(error, "Document text extraction or OCR failed");
      const toolUnavailable = (error as { code?: string }).code === "ENOENT";
      const message = toolUnavailable ? "OCR tools are unavailable. Use the Docker API image or install Tesseract and Poppler for local development." : "The document could not be read or OCR timed out. Check the file and try again.";
      await replaceDocumentPages(document.id, [], "failed", message);
      return reply.code(toolUnavailable ? 503 : 422).send({ error: message });
    } finally {
      await loadingTask?.destroy();
      if (workDirectory) await rm(workDirectory, { recursive: true, force: true });
    }
  }
);

app.get<{ Params: { caseId: string; documentId: string } }>(
  "/api/v1/loan-cases/:caseId/documents/:documentId/pages",
  async (request, reply) => {
    try {
      const data = await listDocumentPages(request.params.caseId, request.params.documentId);
      if (!data) return reply.code(404).send({ error: "Document not found." });
      return { data };
    } catch (error) {
      app.log.error(error, "Failed to load extracted document pages");
      return reply.code(503).send({ error: "Extracted text is temporarily unavailable." });
    }
  }
);

app.get<{ Reply: LoanCaseListResponse | ServiceUnavailableResponse }>(
  "/api/v1/loan-cases",
  {
    schema: {
      response: {
        200: {
          type: "object",
          required: ["data", "meta"],
          properties: {
            data: {
              type: "array",
              items: {
                type: "object",
                required: ["id", "businessName", "requestedAmountInr", "status", "updatedAt"],
                properties: {
                  id: { type: "string" },
                  businessName: { type: "string" },
                  requestedAmountInr: { type: "integer", minimum: 0 },
                  status: { type: "string", enum: ["needs_review", "documents_missing", "in_progress"] },
                  updatedAt: { type: "string", format: "date-time" }
                }
              }
            },
            meta: {
              type: "object",
              required: ["total", "generatedAt"],
              properties: {
                total: { type: "integer", minimum: 0 },
                generatedAt: { type: "string", format: "date-time" }
              }
            }
          }
        },
        503: {
          type: "object",
          required: ["error"],
          properties: { error: { type: "string" } }
        }
      }
    }
  },
  async (_request, reply) => {
    try {
      const data: LoanCase[] = await listLoanCases();
      return {
        data,
        meta: {
          total: data.length,
          generatedAt: new Date().toISOString()
        }
      };
    } catch (error) {
      app.log.error(error, "Failed to query loan cases");
      return reply.code(503).send({ error: "Loan case data is temporarily unavailable." });
    }
  }
);

app.post<{ Body: { businessName?: unknown; requestedAmountInr?: unknown } }>(
  "/api/v1/loan-cases",
  async (request, reply) => {
    if (!isReviewer(request)) return reply.code(403).send({ error: "This action requires the reviewer role." });
    const businessName = typeof request.body?.businessName === "string" ? request.body.businessName.trim().replace(/\s+/g, " ") : "";
    const requestedAmountInr = request.body?.requestedAmountInr;
    if (businessName.length < 2 || businessName.length > 160) {
      return reply.code(400).send({ error: "Business name must be between 2 and 160 characters." });
    }
    if (typeof requestedAmountInr !== "number" || !Number.isSafeInteger(requestedAmountInr) || requestedAmountInr < 1 || requestedAmountInr > 2_000_000_000) {
      return reply.code(400).send({ error: "Requested amount must be a whole INR amount between 1 and 2,000,000,000." });
    }
    const caseId = `LC-${new Date().getUTCFullYear()}-${randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}`;
    try {
      const data = await createLoanCaseWithAudit({
        id: caseId,
        businessName,
        requestedAmountInr,
        actorId: request.sessionUser!.id,
        actorName: request.sessionUser!.displayName
      });
      return reply.code(201).send({ data });
    } catch (error) {
      app.log.error(error, "Failed to create loan case");
      const code = (error as { code?: string }).code;
      return reply.code(code === "23505" ? 409 : 503).send({ error: code === "23505" ? "A case with this generated reference already exists. Try again." : "The case could not be created." });
    }
  }
);

const port = Number(process.env.PORT ?? 4000);
const host = process.env.HOST ?? "0.0.0.0";

try {
  await app.listen({ port, host });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
