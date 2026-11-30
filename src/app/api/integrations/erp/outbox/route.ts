import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { requireRole } from "@/lib/auth/authorization";
import { OutboxService } from "@/lib/erp/outbox-service";
import { OutboxEventState } from "@/types/erp/config";
import { toServiceAuth, handleERPError } from "@/lib/erp/api-helpers";

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json(
        { success: false, error: "Authentication required", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);
    const serviceAuth = toServiceAuth(auth);

    const { searchParams } = new URL(req.url);
    const status = (searchParams.get("status") || undefined) as OutboxEventState | undefined;
    const limit = searchParams.has("limit") ? Number(searchParams.get("limit")) : 20;
    const skip = searchParams.has("skip") ? Number(searchParams.get("skip")) : 0;

    const [summary, eventsResult] = await Promise.all([
      OutboxService.getOutboxSummary(serviceAuth.businessId, serviceAuth.dealershipId),
      OutboxService.listEvents({
        businessId: serviceAuth.businessId,
        dealershipId: serviceAuth.dealershipId,
        status,
        limit,
        skip,
      }),
    ]);

    return NextResponse.json({
      success: true,
      summary,
      events: eventsResult.events,
      total: eventsResult.total,
    });
  } catch (error) {
    return handleERPError(error);
  }
}
