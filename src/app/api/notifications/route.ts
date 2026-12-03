import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { notificationListQuerySchema } from "@/types/notifications-audit";
import { NotificationService } from "@/lib/notifications/notification-service";
import { handleRouteError } from "@/lib/analytics/api-route-helper";

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const parsed = notificationListQuerySchema.safeParse({
      status: searchParams.get("status") || undefined,
      category: searchParams.get("category") || undefined,
      page: searchParams.get("page") || undefined,
      limit: searchParams.get("limit") || undefined,
    });
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: "Invalid query parameters", details: parsed.error.flatten() }, { status: 400 });
    }

    const result = await NotificationService.listNotifications(auth, parsed.data);
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return handleRouteError(err, "Failed to list notifications.");
  }
}
