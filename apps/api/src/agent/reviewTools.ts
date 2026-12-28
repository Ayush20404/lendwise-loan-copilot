import {
  getLatestPolicyReviewRun,
  getLoanCaseById,
  listCaseDocuments,
  listDocumentPages,
  searchCaseEvidence
} from "../loan-cases/repository.js";

export type ReviewToolName = "get_case_summary" | "search_case_evidence" | "get_case_document_page" | "get_latest_policy_check";

export interface ReviewToolDefinition {
  name: ReviewToolName;
  description: string;
  parameters: {
    type: "object";
    properties: Record<string, { type: "string" | "number"; description?: string; minLength?: number; maxLength?: number; minimum?: number; maximum?: number }>;
    required: string[];
    additionalProperties: false;
  };
}

export const reviewToolDefinitions: ReviewToolDefinition[] = [
  {
    name: "get_case_summary",
    description: "Read the current synthetic case fields and attached document metadata for the case in this review session.",
    parameters: { type: "object", properties: {}, required: [], additionalProperties: false }
  },
  {
    name: "search_case_evidence",
    description: "Search extracted text for this case. Returns matching excerpts with source document names and page numbers.",
    parameters: {
      type: "object",
      properties: { query: { type: "string", description: "Words or a phrase to find in extracted document text.", minLength: 2, maxLength: 200 } },
      required: ["query"],
      additionalProperties: false
    }
  },
  {
    name: "get_case_document_page",
    description: "Read the full extracted text from one page of a document already attached to the current case. Use this after evidence search when a precise value is missing from the excerpt.",
    parameters: {
      type: "object",
      properties: {
        documentId: { type: "string", description: "Document ID returned by search_case_evidence.", minLength: 1, maxLength: 100 },
        pageNumber: { type: "number", description: "Page number returned by search_case_evidence.", minimum: 1 }
      },
      required: ["documentId", "pageNumber"],
      additionalProperties: false
    }
  },
  {
    name: "get_latest_policy_check",
    description: "Read the latest saved demo policy-check snapshot, including its version, statuses, explanations, and evidence references.",
    parameters: { type: "object", properties: {}, required: [], additionalProperties: false }
  }
];

function inputObject(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Tool input must be a JSON object.");
  }
  return value as Record<string, unknown>;
}

function requireNoArguments(value: unknown) {
  if (Object.keys(inputObject(value)).length > 0) throw new Error("This tool does not accept arguments.");
}

export async function executeReviewTool(caseId: string, name: string, input: unknown): Promise<unknown> {
  if (name === "get_case_summary") {
    requireNoArguments(input);
    const loanCase = await getLoanCaseById(caseId);
    if (!loanCase) throw new Error("Loan case not found.");
    const documents = await listCaseDocuments(caseId);
    return { loanCase, documents };
  }

  if (name === "search_case_evidence") {
    const args = inputObject(input);
    if (Object.keys(args).some((key) => key !== "query")) throw new Error("Unexpected search tool argument.");
    const query = args.query;
    if (typeof query !== "string" || query.trim().length < 2 || query.trim().length > 200) {
      throw new Error("Search text must be between 2 and 200 characters.");
    }
    return { query: query.trim(), matches: await searchCaseEvidence(caseId, query.trim()) };
  }

  if (name === "get_case_document_page") {
    const args = inputObject(input);
    if (Object.keys(args).some((key) => key !== "documentId" && key !== "pageNumber")) {
      throw new Error("Unexpected document-page tool argument.");
    }
    const documentId = args.documentId;
    const pageNumber = args.pageNumber;
    if (typeof documentId !== "string" || documentId.length < 1 || documentId.length > 100) {
      throw new Error("A valid case document ID is required.");
    }
    if (typeof pageNumber !== "number" || !Number.isInteger(pageNumber) || pageNumber < 1) {
      throw new Error("Page number must be a positive integer.");
    }
    const pages = await listDocumentPages(caseId, documentId);
    const page = pages?.find((candidate) => candidate.pageNumber === pageNumber);
    if (!page) throw new Error("The requested page was not found in this case.");
    return { documentId, pageNumber, text: page.text.slice(0, 12_000) };
  }

  if (name === "get_latest_policy_check") {
    requireNoArguments(input);
    return { policyCheck: await getLatestPolicyReviewRun(caseId) };
  }

  throw new Error(`Unsupported review tool: ${name}`);
}
