import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { NotificationService } from "@/lib/notifications/notification-service";
import { handleRouteError } from "@/lib/analytics/api-route-helper";

export async function GET() {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    const unreadCount = await NotificationService.getUnreadCount(auth);
    return NextResponse.json({ success: true, unreadCount });
  } catch (err) {
    return handleRouteError(err, "Failed to count unread notifications.");
  }
}
