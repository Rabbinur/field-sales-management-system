import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { requireRole } from "@/lib/auth/authorization";
import { AuthError } from "@/lib/auth/errors";
import { SyncPullService } from "@/lib/sync/sync-pull-service";

export async function GET() {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }
    requireRole(auth, ["SALES_REPRESENTATIVE", "DEALERSHIP_ADMIN", "MOTHER_COMPANY_ADMIN"]);

    const data = await SyncPullService.bootstrap(auth);
    return NextResponse.json({ success: true, ...data }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ success: false, error: err.message, code: err.code }, { status: err.statusCode });
    }
    console.error("Sync bootstrap error:", err);
    return NextResponse.json({ success: false, error: "Failed to bootstrap sync dataset." }, { status: 500 });
  }
}
