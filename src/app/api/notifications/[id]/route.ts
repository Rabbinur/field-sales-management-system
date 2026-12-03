import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { NotificationService } from "@/lib/notifications/notification-service";
import { handleRouteError } from "@/lib/analytics/api-route-helper";

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    const { id } = await context.params;
    const notification = await NotificationService.getNotificationById(auth, id);
    return NextResponse.json({ success: true, notification });
  } catch (err) {
    return handleRouteError(err, "Failed to get notification.");
  }
}
