import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { validateCsrfOrigin } from "@/lib/auth/csrf";
import { NotificationService } from "@/lib/notifications/notification-service";
import { handleRouteError } from "@/lib/analytics/api-route-helper";

export async function POST(req: NextRequest) {
  try {
    if (!validateCsrfOrigin(req)) return NextResponse.json({ success: false, error: "Cross-site request blocked." }, { status: 403 });
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    const modifiedCount = await NotificationService.markAllRead(auth);
    return NextResponse.json({ success: true, modifiedCount });
  } catch (err) {
    return handleRouteError(err, "Failed to mark all notifications read.");
  }
}
