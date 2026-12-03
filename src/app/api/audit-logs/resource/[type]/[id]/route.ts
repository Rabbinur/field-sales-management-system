import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { AuditQueryService } from "@/lib/audit/audit-query-service";
import { handleRouteError } from "@/lib/analytics/api-route-helper";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ type: string; id: string }> }
) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    const { type, id } = await context.params;
    const logs = await AuditQueryService.getResourceHistory(auth, type, id);
    return NextResponse.json({ success: true, logs });
  } catch (err) {
    return handleRouteError(err, "Failed to retrieve resource audit history.");
  }
}
