import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { TargetService } from "@/lib/targets/target-service";
import { handleRouteError } from "@/lib/analytics/api-route-helper";

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    const { id } = await context.params;
    const target = await TargetService.getTargetById(auth, id);
    return NextResponse.json({ success: true, achievement: target.achievement });
  } catch (err) {
    return handleRouteError(err, "Failed to compute target achievement.");
  }
}
