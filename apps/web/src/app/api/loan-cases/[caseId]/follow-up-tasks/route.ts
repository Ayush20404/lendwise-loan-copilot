import { sessionAuthorization } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ caseId: string }> }
) {
  const { caseId } = await params;
  const apiBaseUrl = process.env.LOAN_API_BASE_URL ?? "http://127.0.0.1:4000";
  try {
    const upstream = await fetch(
      `${apiBaseUrl}/api/v1/loan-cases/${encodeURIComponent(caseId)}/follow-up-tasks`,
      { headers: sessionAuthorization(request), cache: "no-store" }
    );
    return new Response(upstream.body, {
      status: upstream.status,
      headers: { "Content-Type": upstream.headers.get("content-type") ?? "application/json" }
    });
  } catch {
    return Response.json({ error: "Case follow-up tasks are unavailable." }, { status: 502 });
  }
}
