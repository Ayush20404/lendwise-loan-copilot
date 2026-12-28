import { randomUUID } from "node:crypto";
import { pool } from "../db/pool.js";

export type LoanCaseStatus = "needs_review" | "documents_missing" | "in_progress";

export interface LoanCase {
  id: string;
  businessName: string;
  requestedAmountInr: number;
  status: LoanCaseStatus;
  updatedAt: string;
}

export interface CaseDocument {
  id: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
  processingStatus: "pending" | "text_extracted" | "ocr_extracted" | "no_text" | "failed" | "not_supported";
  pageCount: number;
}

export interface DocumentPage {
  pageNumber: number;
  text: string;
}

export interface EvidenceMatch {
  documentId: string;
  fileName: string;
  pageNumber: number;
  excerpt: string;
}

export interface StoredCaseDocument extends CaseDocument {
  caseId: string;
  storageName: string;
}

interface LoanCaseRow {
  id: string;
  business_name: string;
  requested_amount_inr: string;
  status: LoanCaseStatus;
  updated_at: Date;
}

interface CaseDocumentRow {
  id: string;
  loan_case_id: string;
  original_name: string;
  storage_name: string;
  content_type: string;
  size_bytes: number;
  uploaded_at: Date;
  processing_status: CaseDocument["processingStatus"];
  page_count: number;
}

function mapDocument(row: CaseDocumentRow): StoredCaseDocument {
  return {
    id: row.id,
    caseId: row.loan_case_id,
    fileName: row.original_name,
    storageName: row.storage_name,
    contentType: row.content_type,
    sizeBytes: row.size_bytes,
    uploadedAt: row.uploaded_at.toISOString(),
    processingStatus: row.processing_status,
    pageCount: row.page_count
  };
}

export async function listLoanCases(): Promise<LoanCase[]> {
  const result = await pool.query<LoanCaseRow>(
    `SELECT id, business_name, requested_amount_inr, status, updated_at
     FROM loan_cases
     ORDER BY updated_at DESC, id ASC`
  );

  return result.rows.map((row) => ({
    id: row.id,
    businessName: row.business_name,
    requestedAmountInr: Number(row.requested_amount_inr),
    status: row.status,
    updatedAt: row.updated_at.toISOString()
  }));
}

export async function createLoanCaseWithAudit(input: {
  id: string;
  businessName: string;
  requestedAmountInr: number;
  actorId: string;
  actorName: string;
}): Promise<LoanCase> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<LoanCaseRow>(
      `INSERT INTO loan_cases (id, business_name, requested_amount_inr, status, updated_at)
       VALUES ($1, $2, $3, 'needs_review', NOW())
       RETURNING id, business_name, requested_amount_inr, status, updated_at`,
      [input.id, input.businessName, input.requestedAmountInr]
    );
    await client.query(
      `INSERT INTO case_review_activities (id, loan_case_id, actor_id, actor_name, action, note)
       VALUES ($1, $2, $3, $4, 'case_created', $5)`,
      [randomUUID(), input.id, input.actorId, input.actorName, `Case created for ${input.businessName}; requested amount INR ${input.requestedAmountInr.toLocaleString("en-IN")}.`]
    );
    await client.query("COMMIT");
    const row = result.rows[0]!;
    return {
      id: row.id,
      businessName: row.business_name,
      requestedAmountInr: Number(row.requested_amount_inr),
      status: row.status,
      updatedAt: row.updated_at.toISOString()
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function getLoanCaseById(id: string): Promise<LoanCase | null> {
  const result = await pool.query<LoanCaseRow>(
    `SELECT id, business_name, requested_amount_inr, status, updated_at
     FROM loan_cases WHERE id = $1`,
    [id]
  );
  const row = result.rows[0];
  if (!row) return null;

  return {
    id: row.id,
    businessName: row.business_name,
    requestedAmountInr: Number(row.requested_amount_inr),
    status: row.status,
    updatedAt: row.updated_at.toISOString()
  };
}

export async function listCaseDocuments(caseId: string): Promise<CaseDocument[]> {
  const result = await pool.query<CaseDocumentRow>(
    `SELECT id, loan_case_id, original_name, storage_name, content_type, size_bytes, uploaded_at,
            processing_status, page_count
     FROM case_documents WHERE loan_case_id = $1
     ORDER BY uploaded_at DESC, id ASC`,
    [caseId]
  );
  return result.rows.map(mapDocument);
}

export async function createCaseDocument(input: {
  id: string;
  caseId: string;
  fileName: string;
  storageName: string;
  contentType: string;
  sizeBytes: number;
  fileBytes?: Buffer;
}): Promise<StoredCaseDocument> {
  const result = await pool.query<CaseDocumentRow>(
    `INSERT INTO case_documents
       (id, loan_case_id, original_name, storage_name, content_type, size_bytes, file_bytes)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, loan_case_id, original_name, storage_name, content_type, size_bytes, uploaded_at,
               processing_status, page_count`,
    [input.id, input.caseId, input.fileName, input.storageName, input.contentType, input.sizeBytes, input.fileBytes ?? null]
  );
  return mapDocument(result.rows[0]);
}

export async function getCaseDocument(caseId: string, documentId: string): Promise<StoredCaseDocument | null> {
  const result = await pool.query<CaseDocumentRow>(
    `SELECT id, loan_case_id, original_name, storage_name, content_type, size_bytes, uploaded_at,
            processing_status, page_count
     FROM case_documents WHERE loan_case_id = $1 AND id = $2`,
    [caseId, documentId]
  );
  return result.rows[0] ? mapDocument(result.rows[0]) : null;
}

export async function replaceDocumentPages(
  documentId: string,
  pages: DocumentPage[],
  processingStatus: CaseDocument["processingStatus"],
  processingError: string | null = null
) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM document_pages WHERE document_id = $1", [documentId]);
    for (const page of pages) {
      await client.query(
        `INSERT INTO document_pages (document_id, page_number, extracted_text)
         VALUES ($1, $2, $3)`,
        [documentId, page.pageNumber, page.text]
      );
    }
    await client.query(
      `UPDATE case_documents
       SET processing_status = $2, page_count = $3, processing_error = $4
       WHERE id = $1`,
      [documentId, processingStatus, pages.length, processingError]
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function listDocumentPages(caseId: string, documentId: string): Promise<DocumentPage[] | null> {
  const result = await pool.query<{ page_number: number; extracted_text: string }>(
    `SELECT pages.page_number, pages.extracted_text
     FROM document_pages AS pages
     JOIN case_documents AS documents ON documents.id = pages.document_id
     WHERE documents.loan_case_id = $1 AND documents.id = $2
     ORDER BY pages.page_number ASC`,
    [caseId, documentId]
  );
  const exists = await pool.query("SELECT 1 FROM case_documents WHERE loan_case_id = $1 AND id = $2", [caseId, documentId]);
  if (!exists.rowCount) return null;
  return result.rows.map((row) => ({ pageNumber: row.page_number, text: row.extracted_text }));
}

export async function searchCaseEvidence(caseId: string, query: string): Promise<EvidenceMatch[]> {
  const result = await pool.query<{
    document_id: string;
    original_name: string;
    page_number: number;
    excerpt: string;
  }>(
    `SELECT documents.id AS document_id,
            documents.original_name,
            pages.page_number,
            ts_headline('simple', pages.extracted_text, websearch_to_tsquery('simple', $2),
              'StartSel=<mark>, StopSel=</mark>, MaxWords=120, MinWords=20, MaxFragments=1') AS excerpt
     FROM document_pages AS pages
     JOIN case_documents AS documents ON documents.id = pages.document_id
     WHERE documents.loan_case_id = $1
       AND to_tsvector('simple', pages.extracted_text) @@ websearch_to_tsquery('simple', $2)
     ORDER BY ts_rank(to_tsvector('simple', pages.extracted_text), websearch_to_tsquery('simple', $2)) DESC,
              documents.uploaded_at DESC, pages.page_number ASC
     LIMIT 20`,
    [caseId, query]
  );
  return result.rows.map((row) => ({
    documentId: row.document_id,
    fileName: row.original_name,
    pageNumber: row.page_number,
    excerpt: row.excerpt
  }));
}

export interface StoredPolicyReviewRun {
  id: string;
  policyVersion: string;
  overallStatus: "pass" | "needs_information" | "review_required";
  evaluatedAt: string;
  findings: unknown[];
}

interface PolicyReviewRunRow {
  id: string;
  policy_version: string;
  overall_status: StoredPolicyReviewRun["overallStatus"];
  evaluated_at: Date;
  findings: unknown[];
}

function mapPolicyReviewRun(row: PolicyReviewRunRow): StoredPolicyReviewRun {
  return {
    id: row.id,
    policyVersion: row.policy_version,
    overallStatus: row.overall_status,
    evaluatedAt: row.evaluated_at.toISOString(),
    findings: row.findings
  };
}

export async function createPolicyReviewRun(input: {
  id: string;
  caseId: string;
  policyVersion: string;
  overallStatus: StoredPolicyReviewRun["overallStatus"];
  findings: unknown[];
}): Promise<StoredPolicyReviewRun> {
  const result = await pool.query<PolicyReviewRunRow>(
    `INSERT INTO policy_review_runs (id, loan_case_id, policy_version, overall_status, findings)
     VALUES ($1, $2, $3, $4, $5::jsonb)
     RETURNING id, policy_version, overall_status, evaluated_at, findings`,
    [input.id, input.caseId, input.policyVersion, input.overallStatus, JSON.stringify(input.findings)]
  );
  return mapPolicyReviewRun(result.rows[0]);
}

export async function getLatestPolicyReviewRun(caseId: string): Promise<StoredPolicyReviewRun | null> {
  const result = await pool.query<PolicyReviewRunRow>(
    `SELECT id, policy_version, overall_status, evaluated_at, findings
     FROM policy_review_runs WHERE loan_case_id = $1
     ORDER BY evaluated_at DESC, id DESC LIMIT 1`,
    [caseId]
  );
  return result.rows[0] ? mapPolicyReviewRun(result.rows[0]) : null;
}

export interface StoredAgentReviewRun {
  id: string;
  model: string;
  question: string;
  answer: string;
  toolCalls: unknown[];
  sources: unknown[];
  createdAt: string;
}

export type CaseReviewActivityAction = "note_added" | "information_requested" | "escalated" | "task_completed" | "case_created";

export interface CaseReviewActivity {
  id: string;
  actorName: string;
  action: CaseReviewActivityAction;
  note: string;
  createdAt: string;
  relatedTaskId: string | null;
}

export interface CaseFollowUpTask {
  id: string;
  taskType: "information_follow_up" | "escalation_review";
  title: string;
  details: string;
  status: "open" | "completed";
  dueAt: string;
  createdAt: string;
  completedAt: string | null;
}

export interface CaseFollowUpQueueItem extends CaseFollowUpTask {
  caseId: string;
  businessName: string;
}

interface CaseReviewActivityRow {
  id: string;
  actor_name: string;
  action: CaseReviewActivityAction;
  note: string;
  created_at: Date;
  related_task_id: string | null;
}

interface CaseFollowUpTaskRow {
  id: string;
  task_type: CaseFollowUpTask["taskType"];
  title: string;
  details: string;
  status: CaseFollowUpTask["status"];
  due_at: Date;
  created_at: Date;
  completed_at: Date | null;
}

function mapCaseReviewActivity(row: CaseReviewActivityRow): CaseReviewActivity {
  return {
    id: row.id,
    actorName: row.actor_name,
    action: row.action,
    note: row.note,
    createdAt: row.created_at.toISOString(),
    relatedTaskId: row.related_task_id
  };
}

function mapCaseFollowUpTask(row: CaseFollowUpTaskRow): CaseFollowUpTask {
  return {
    id: row.id,
    taskType: row.task_type,
    title: row.title,
    details: row.details,
    status: row.status,
    dueAt: row.due_at.toISOString(),
    createdAt: row.created_at.toISOString(),
    completedAt: row.completed_at?.toISOString() ?? null
  };
}

export async function createCaseReviewActivity(input: {
  id: string;
  caseId: string;
  actorId: string;
  actorName: string;
  action: CaseReviewActivityAction;
  note: string;
  taskId: string;
}): Promise<{ activity: CaseReviewActivity; followUpTask: CaseFollowUpTask | null }> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<CaseReviewActivityRow>(
      `INSERT INTO case_review_activities (id, loan_case_id, actor_id, actor_name, action, note)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, actor_name, action, note, created_at, related_task_id`,
      [input.id, input.caseId, input.actorId, input.actorName, input.action, input.note]
    );
    let followUpTask: CaseFollowUpTask | null = null;
    if (input.action === "information_requested" || input.action === "escalated") {
      const isEscalation = input.action === "escalated";
      const taskResult = await client.query<CaseFollowUpTaskRow>(
        `INSERT INTO case_follow_up_tasks
           (id, loan_case_id, source_activity_id, task_type, title, details, due_at)
         VALUES ($1, $2, $3, $4, $5, $6,
           NOW() + CASE WHEN $4 = 'escalation_review' THEN INTERVAL '1 day' ELSE INTERVAL '3 days' END)
         RETURNING id, task_type, title, details, status, due_at, created_at, completed_at`,
        [
          input.taskId,
          input.caseId,
          input.id,
          isEscalation ? "escalation_review" : "information_follow_up",
          isEscalation ? "Review escalated case" : "Follow up on requested information",
          input.note
        ]
      );
      followUpTask = mapCaseFollowUpTask(taskResult.rows[0]);
    }
    await client.query("COMMIT");
    return { activity: mapCaseReviewActivity(result.rows[0]), followUpTask };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function listCaseReviewActivities(caseId: string, limit = 50): Promise<CaseReviewActivity[]> {
  const result = await pool.query<CaseReviewActivityRow>(
    `SELECT id, actor_name, action, note, created_at, related_task_id
     FROM case_review_activities WHERE loan_case_id = $1
     ORDER BY created_at DESC, id DESC LIMIT $2`,
    [caseId, Math.min(Math.max(Math.trunc(limit), 1), 100)]
  );
  return result.rows.map(mapCaseReviewActivity);
}

export async function listCaseFollowUpTasks(caseId: string, limit = 50): Promise<CaseFollowUpTask[]> {
  const result = await pool.query<CaseFollowUpTaskRow>(
    `SELECT id, task_type, title, details, status, due_at, created_at, completed_at
     FROM case_follow_up_tasks WHERE loan_case_id = $1
     ORDER BY CASE WHEN status = 'open' THEN 0 ELSE 1 END, due_at ASC, id ASC LIMIT $2`,
    [caseId, Math.min(Math.max(Math.trunc(limit), 1), 100)]
  );
  return result.rows.map(mapCaseFollowUpTask);
}

export async function listOpenFollowUpQueue(limit = 100): Promise<CaseFollowUpQueueItem[]> {
  const result = await pool.query<CaseFollowUpTaskRow & { loan_case_id: string; business_name: string }>(
    `SELECT tasks.id, tasks.task_type, tasks.title, tasks.details, tasks.status,
            tasks.due_at, tasks.created_at, tasks.completed_at,
            tasks.loan_case_id, cases.business_name
     FROM case_follow_up_tasks AS tasks
     JOIN loan_cases AS cases ON cases.id = tasks.loan_case_id
     WHERE tasks.status = 'open'
     ORDER BY tasks.due_at ASC, tasks.id ASC LIMIT $1`,
    [Math.min(Math.max(Math.trunc(limit), 1), 250)]
  );
  return result.rows.map((row) => ({
    ...mapCaseFollowUpTask(row),
    caseId: row.loan_case_id,
    businessName: row.business_name
  }));
}

export async function completeCaseFollowUpTask(input: {
  taskId: string;
  activityId: string;
  caseId: string;
  actorId: string;
  actorName: string;
}): Promise<{ task: CaseFollowUpTask; activity: CaseReviewActivity | null } | null> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const taskResult = await client.query<CaseFollowUpTaskRow>(
      `SELECT id, task_type, title, details, status, due_at, created_at, completed_at
       FROM case_follow_up_tasks WHERE loan_case_id = $1 AND id = $2 FOR UPDATE`,
      [input.caseId, input.taskId]
    );
    const existing = taskResult.rows[0];
    if (!existing) {
      await client.query("ROLLBACK");
      return null;
    }
    if (existing.status === "completed") {
      await client.query("COMMIT");
      return { task: mapCaseFollowUpTask(existing), activity: null };
    }

    const updatedResult = await client.query<CaseFollowUpTaskRow>(
      `UPDATE case_follow_up_tasks
       SET status = 'completed', completed_at = NOW(), completed_by = $3
       WHERE loan_case_id = $1 AND id = $2
       RETURNING id, task_type, title, details, status, due_at, created_at, completed_at`,
      [input.caseId, input.taskId, input.actorId]
    );
    const activityResult = await client.query<CaseReviewActivityRow>(
      `INSERT INTO case_review_activities
         (id, loan_case_id, actor_id, actor_name, action, note, related_task_id)
       VALUES ($1, $2, $3, $4, 'task_completed', $5, $6)
       RETURNING id, actor_name, action, note, created_at, related_task_id`,
      [input.activityId, input.caseId, input.actorId, input.actorName, `Completed follow-up task: ${existing.title}`, input.taskId]
    );
    await client.query("COMMIT");
    return {
      task: mapCaseFollowUpTask(updatedResult.rows[0]),
      activity: mapCaseReviewActivity(activityResult.rows[0])
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

interface AgentReviewRunRow {
  id: string;
  model: string;
  question: string;
  answer: string;
  tool_calls: unknown[];
  sources: unknown[];
  created_at: Date;
}

function mapAgentReviewRun(row: AgentReviewRunRow): StoredAgentReviewRun {
  return {
    id: row.id,
    model: row.model,
    question: row.question,
    answer: row.answer,
    toolCalls: row.tool_calls,
    sources: row.sources,
    createdAt: row.created_at.toISOString()
  };
}

export async function createAgentReviewRun(input: {
  id: string;
  caseId: string;
  model: string;
  question: string;
  answer: string;
  toolCalls: unknown[];
  sources: unknown[];
}): Promise<StoredAgentReviewRun> {
  const result = await pool.query<AgentReviewRunRow>(
    `INSERT INTO agent_review_runs (id, loan_case_id, model, question, answer, tool_calls, sources)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb)
     RETURNING id, model, question, answer, tool_calls, sources, created_at`,
    [input.id, input.caseId, input.model, input.question, input.answer, JSON.stringify(input.toolCalls), JSON.stringify(input.sources)]
  );
  return mapAgentReviewRun(result.rows[0]);
}

export async function listAgentReviewRuns(caseId: string, limit = 5): Promise<StoredAgentReviewRun[]> {
  const result = await pool.query<AgentReviewRunRow>(
    `SELECT id, model, question, answer, tool_calls, sources, created_at
     FROM agent_review_runs WHERE loan_case_id = $1
     ORDER BY created_at DESC, id DESC LIMIT $2`,
    [caseId, Math.min(Math.max(Math.trunc(limit), 1), 20)]
  );
  return result.rows.map(mapAgentReviewRun);
}
