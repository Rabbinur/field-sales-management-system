import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { validateCsrfOrigin } from "@/lib/auth/csrf";
import { createTargetSchema, targetListQuerySchema } from "@/types/targets-analytics";
import { TargetService } from "@/lib/targets/target-service";
import { invalidateAnalyticsCache } from "@/lib/analytics/analytics-helpers";
import { handleRouteError } from "@/lib/analytics/api-route-helper";

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }
    const { searchParams } = new URL(req.url);
    const parsed = targetListQuerySchema.safeParse({
      targetLevel: searchParams.get("targetLevel") || undefined,
      targetMetric: searchParams.get("targetMetric") || undefined,
      status: searchParams.get("status") || undefined,
      dealershipId: searchParams.get("dealershipId") || undefined,
      srId: searchParams.get("srId") || undefined,
      page: searchParams.get("page") || undefined,
      limit: searchParams.get("limit") || undefined,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid target query parameters", details: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const result = await TargetService.listTargets(auth, parsed.data);
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return handleRouteError(err, "Failed to list targets.");
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!validateCsrfOrigin(req)) {
      return NextResponse.json({ success: false, error: "Cross-site request blocked." }, { status: 403 });
    }
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }
    const body = await req.json();
    const parsed = createTargetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid target input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const target = await TargetService.createTarget(auth, parsed.data);
    invalidateAnalyticsCache(target.businessId);
    return NextResponse.json({ success: true, target }, { status: 201 });
  } catch (err) {
    return handleRouteError(err, "Failed to create target.");
  }
}
