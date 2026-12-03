import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { auditQuerySchema } from "@/types/notifications-audit";
import { AuditQueryService } from "@/lib/audit/audit-query-service";
import { handleRouteError } from "@/lib/analytics/api-route-helper";

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    const { searchParams } = new URL(req.url);
    const parsed = auditQuerySchema.safeParse({
      startDate: searchParams.get("startDate") || undefined,
      endDate: searchParams.get("endDate") || undefined,
      actorUserId: searchParams.get("actorUserId") || undefined,
      actorRole: searchParams.get("actorRole") || undefined,
      action: searchParams.get("action") || undefined,
      resourceType: searchParams.get("resourceType") || undefined,
      resourceId: searchParams.get("resourceId") || undefined,
      outcome: searchParams.get("outcome") || undefined,
      dealershipId: searchParams.get("dealershipId") || undefined,
      correlationId: searchParams.get("correlationId") || undefined,
      page: searchParams.get("page") || undefined,
      limit: searchParams.get("limit") || undefined,
    });
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: "Invalid audit query parameters", details: parsed.error.flatten() }, { status: 400 });
    }
    const result = await AuditQueryService.listAuditLogs(auth, parsed.data);
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return handleRouteError(err, "Failed to query audit logs.");
  }
}
