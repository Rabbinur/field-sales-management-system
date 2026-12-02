import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { requireRole } from "@/lib/auth/authorization";
import { AuthError } from "@/lib/auth/errors";
import { syncPullQuerySchema } from "@/types/offline";
import { SyncPullService } from "@/lib/sync/sync-pull-service";

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }
    requireRole(auth, ["SALES_REPRESENTATIVE", "DEALERSHIP_ADMIN", "MOTHER_COMPANY_ADMIN"]);

    const { searchParams } = new URL(req.url);
    const parsed = syncPullQuerySchema.safeParse({
      cursor: searchParams.get("cursor") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid pull parameters", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = await SyncPullService.pullIncremental(auth, parsed.data.cursor, parsed.data.limit);
    return NextResponse.json({ success: true, ...data }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ success: false, error: err.message, code: err.code }, { status: err.statusCode });
    }
    console.error("Sync pull error:", err);
    return NextResponse.json({ success: false, error: "Failed to pull incremental updates." }, { status: 500 });
  }
}
