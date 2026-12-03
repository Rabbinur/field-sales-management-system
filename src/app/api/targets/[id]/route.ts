import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { validateCsrfOrigin } from "@/lib/auth/csrf";
import { updateTargetSchema } from "@/types/targets-analytics";
import { TargetService } from "@/lib/targets/target-service";
import { invalidateAnalyticsCache } from "@/lib/analytics/analytics-helpers";
import { handleRouteError } from "@/lib/analytics/api-route-helper";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }
    const { id } = await context.params;
    const target = await TargetService.getTargetById(auth, id);
    return NextResponse.json({ success: true, target });
  } catch (err) {
    return handleRouteError(err, "Failed to retrieve target.");
  }
}

export async function PATCH(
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
    const parsed = updateTargetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid target update input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const { id } = await context.params;
    const target = await TargetService.updateTarget(auth, id, parsed.data);
    invalidateAnalyticsCache(target.businessId);
    return NextResponse.json({ success: true, target });
  } catch (err) {
    return handleRouteError(err, "Failed to update target.");
  }
}
