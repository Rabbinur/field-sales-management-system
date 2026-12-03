import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { validateCsrfOrigin } from "@/lib/auth/csrf";
import { NotificationService } from "@/lib/notifications/notification-service";
import { handleRouteError } from "@/lib/analytics/api-route-helper";

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    if (!validateCsrfOrigin(req)) return NextResponse.json({ success: false, error: "Cross-site request blocked." }, { status: 403 });
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    const { id } = await context.params;
    const notification = await NotificationService.markUnread(auth, id);
    return NextResponse.json({ success: true, notification });
  } catch (err) {
    return handleRouteError(err, "Failed to mark notification unread.");
  }
}
