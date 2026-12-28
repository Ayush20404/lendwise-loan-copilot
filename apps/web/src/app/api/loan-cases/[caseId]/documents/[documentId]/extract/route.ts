import { sessionAuthorization } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ caseId: string; documentId: string }> }
) {
  const { caseId, documentId } = await params;
  const apiBaseUrl = process.env.LOAN_API_BASE_URL ?? "http://127.0.0.1:4000";

  try {
    const upstream = await fetch(
      `${apiBaseUrl}/api/v1/loan-cases/${encodeURIComponent(caseId)}/documents/${encodeURIComponent(documentId)}/extract`,
      { method: "POST", headers: sessionAuthorization(request), cache: "no-store" }
    );
    return new Response(upstream.body, {
      status: upstream.status,
      headers: { "Content-Type": upstream.headers.get("content-type") ?? "application/json" }
    });
  } catch {
    return Response.json({ error: "The document processing service could not be reached." }, { status: 502 });
  }
}
