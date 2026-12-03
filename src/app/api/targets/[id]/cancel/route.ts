import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { validateCsrfOrigin } from "@/lib/auth/csrf";
import { targetReasonSchema } from "@/types/targets-analytics";
import { TargetService } from "@/lib/targets/target-service";
import { handleRouteError } from "@/lib/analytics/api-route-helper";

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    if (!validateCsrfOrigin(req)) {
      return NextResponse.json({ success: false, error: "Cross-site request blocked." }, { status: 403 });
    }
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const parsed = targetReasonSchema.safeParse(body);
    const { id } = await context.params;
    const target = await TargetService.transitionStatus(auth, id, "CANCELLED", parsed.success ? parsed.data.reason : undefined);
    return NextResponse.json({ success: true, target });
  } catch (err) {
    return handleRouteError(err, "Failed to cancel target.");
  }
}
