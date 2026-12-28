import type { CaseDocument, LoanCase } from "../loan-cases/repository.js";

export const policyVersion = "DEMO-SME-OPS-1.0";
export type FindingStatus = "pass" | "needs_information" | "review_required";

export interface PolicyEvidenceReference {
  kind: "case_field" | "document";
  label: string;
  documentId?: string;
}

export interface PolicyFinding {
  ruleId: string;
  title: string;
  status: FindingStatus;
  explanation: string;
  evidence: PolicyEvidenceReference[];
}

export interface PolicyReviewRun {
  id: string;
  policyVersion: string;
  overallStatus: FindingStatus;
  evaluatedAt: string;
  findings: PolicyFinding[];
}

const demoAmountLimitInr = 5_000_000;

export function evaluatePolicyChecks(
  loanCase: LoanCase,
  documents: CaseDocument[]
): Omit<PolicyReviewRun, "id" | "evaluatedAt"> {
  const amountEvidence: PolicyEvidenceReference[] = [{
    kind: "case_field",
    label: `Requested amount: INR ${loanCase.requestedAmountInr.toLocaleString("en-IN")}`
  }];
  const findings: PolicyFinding[] = [
    {
      ruleId: "DEMO-AMOUNT-BAND",
      title: "Requested amount within sample review band",
      status: loanCase.requestedAmountInr <= demoAmountLimitInr ? "pass" : "review_required",
      explanation: loanCase.requestedAmountInr <= demoAmountLimitInr
        ? "The amount is at or below the fictional INR 50 lakh review band. This check does not assess repayment ability or eligibility."
        : "The amount is above the fictional INR 50 lakh review band and needs a human reviewer to inspect the applicable policy.",
      evidence: amountEvidence
    },
    {
      ruleId: "DEMO-EVIDENCE-ATTACHED",
      title: "Supporting evidence attached",
      status: documents.length > 0 ? "pass" : "needs_information",
      explanation: documents.length > 0
        ? `${documents.length} supporting document${documents.length === 1 ? " is" : "s are"} attached. The check confirms intake only; it does not confirm document completeness or authenticity.`
        : "No supporting documents are attached yet.",
      evidence: documents.map((document) => ({
        kind: "document",
        label: document.fileName,
        documentId: document.id
      }))
    },
    evaluateTextAvailability(documents)
  ];

  const overallStatus: FindingStatus = findings.some((finding) => finding.status === "review_required")
    ? "review_required"
    : findings.some((finding) => finding.status === "needs_information")
      ? "needs_information"
      : "pass";

  return { policyVersion, overallStatus, findings };
}

function evaluateTextAvailability(documents: CaseDocument[]): PolicyFinding {
  const pdfDocuments = documents.filter((document) => document.contentType === "application/pdf");
  const imageDocuments = documents.filter((document) => document.contentType.startsWith("image/"));
  const evidence = documents.map((document) => ({
    kind: "document" as const,
    label: `${document.fileName} · ${document.processingStatus.replaceAll("_", " ")}`,
    documentId: document.id
  }));

  if (documents.length === 0) {
    return {
      ruleId: "DEMO-TEXT-AVAILABLE",
      title: "Document text available for inspection",
      status: "needs_information",
      explanation: "Attach supporting documents before checking text extraction status.",
      evidence: []
    };
  }
  if (documents.every((document) => document.processingStatus === "text_extracted" || document.processingStatus === "ocr_extracted")) {
    return {
      ruleId: "DEMO-TEXT-AVAILABLE",
      title: "Document text available for inspection",
      status: "pass",
      explanation: "Text was extracted from each attached PDF or image. OCR output may contain recognition errors; a reviewer must confirm the original source pages.",
      evidence
    };
  }

  const needsOcr = imageDocuments.some((document) => document.processingStatus !== "ocr_extracted") || pdfDocuments.some((document) => document.processingStatus === "no_text" || document.processingStatus === "not_supported");
  return {
    ruleId: "DEMO-TEXT-AVAILABLE",
    title: "Document text available for inspection",
    status: "needs_information",
    explanation: needsOcr
      ? "At least one image or scanned PDF needs OCR or manual review before its contents can be inspected as text."
      : "Extract text from the attached PDFs before running a content review.",
    evidence
  };
}
