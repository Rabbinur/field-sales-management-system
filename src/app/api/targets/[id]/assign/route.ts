import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { validateCsrfOrigin } from "@/lib/auth/csrf";
import { assignTargetSchema } from "@/types/targets-analytics";
import { TargetService } from "@/lib/targets/target-service";
import { invalidateAnalyticsCache } from "@/lib/analytics/analytics-helpers";
import { handleRouteError } from "@/lib/analytics/api-route-helper";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!validateCsrfOrigin(req)) {
      return NextResponse.json({ success: false, error: "Cross-site request blocked." }, { status: 403 });
    }
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }
    const body = await req.json();
    const parsed = assignTargetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid assignment payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const { id } = await context.params;
    const target = await TargetService.assignChildTarget(auth, id, parsed.data);
    invalidateAnalyticsCache(target.businessId);
    return NextResponse.json({ success: true, target }, { status: 201 });
  } catch (err) {
    return handleRouteError(err, "Failed to assign child target.");
  }
}
