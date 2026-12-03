import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { AuditQueryService } from "@/lib/audit/audit-query-service";
import { handleRouteError } from "@/lib/analytics/api-route-helper";

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    const { searchParams } = new URL(req.url);
    const summary = await AuditQueryService.getAuditSummary(auth, {
      startDate: searchParams.get("startDate") || undefined,
      endDate: searchParams.get("endDate") || undefined,
      dealershipId: searchParams.get("dealershipId") || undefined,
    });
    return NextResponse.json({ success: true, summary });
  } catch (err) {
    return handleRouteError(err, "Failed to summarize audit logs.");
  }
}
