import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { validateCsrfOrigin } from "@/lib/auth/csrf";
import { updateNotificationPrefsSchema } from "@/types/notifications-audit";
import { NotificationPreferencesService } from "@/lib/notifications/notification-preferences-service";
import { handleRouteError } from "@/lib/analytics/api-route-helper";

export async function GET() {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    const preferences = await NotificationPreferencesService.getPreferences(auth);
    return NextResponse.json({ success: true, preferences });
  } catch (err) {
    return handleRouteError(err, "Failed to retrieve notification preferences.");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    if (!validateCsrfOrigin(req)) return NextResponse.json({ success: false, error: "Cross-site request blocked." }, { status: 403 });
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    const body = await req.json();
    const parsed = updateNotificationPrefsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: "Invalid preferences payload", details: parsed.error.flatten() }, { status: 400 });
    }
    const preferences = await NotificationPreferencesService.updatePreferences(auth, parsed.data);
    return NextResponse.json({ success: true, preferences });
  } catch (err) {
    return handleRouteError(err, "Failed to update notification preferences.");
  }
}
