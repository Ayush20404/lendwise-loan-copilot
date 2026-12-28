import { sessionAuthorization } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ caseId: string; documentId: string }> }
) {
  const { caseId, documentId } = await params;
  const apiBaseUrl = process.env.LOAN_API_BASE_URL ?? "http://127.0.0.1:4000";

  try {
    const upstream = await fetch(
      `${apiBaseUrl}/api/v1/loan-cases/${encodeURIComponent(caseId)}/documents/${encodeURIComponent(documentId)}/content`,
      { headers: sessionAuthorization(request), cache: "no-store" }
    );
    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        "Content-Type": upstream.headers.get("content-type") ?? "application/octet-stream",
        "Content-Disposition": upstream.headers.get("content-disposition") ?? "attachment"
      }
    });
  } catch {
    return Response.json({ error: "The document service could not be reached." }, { status: 502 });
  }
}
