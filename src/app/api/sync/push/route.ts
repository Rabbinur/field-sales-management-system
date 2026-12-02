import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { requireRole } from "@/lib/auth/authorization";
import { validateCsrfOrigin } from "@/lib/auth/csrf";
import { AuthError } from "@/lib/auth/errors";
import { syncPushRequestSchema } from "@/types/offline";
import { SyncPushService } from "@/lib/sync/sync-push-service";

export async function POST(req: NextRequest) {
  try {
    if (!validateCsrfOrigin(req)) {
      return NextResponse.json({ success: false, error: "Cross-site request blocked." }, { status: 403 });
    }

    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }
    requireRole(auth, ["SALES_REPRESENTATIVE", "DEALERSHIP_ADMIN", "MOTHER_COMPANY_ADMIN"]);

    const body = await req.json();
    const parsed = syncPushRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid sync push payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = await SyncPushService.processBatch(auth, parsed.data.operations);
    return NextResponse.json({ success: true, ...data }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ success: false, error: err.message, code: err.code }, { status: err.statusCode });
    }
    console.error("Sync push error:", err);
    return NextResponse.json({ success: false, error: "Failed to process sync push batch." }, { status: 500 });
  }
}
