import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { handleERPError } from "@/lib/erp/api-helpers";
import { ReconciliationService } from "@/lib/reconciliation/reconciliation-service";

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json(
        { success: false, error: "Authentication required", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }

    const sp = req.nextUrl.searchParams;
    const page = Number(sp.get("page") || "1") || 1;
    const limit = Number(sp.get("limit") || "10") || 10;

    const runs = await ReconciliationService.listRuns(auth, page, limit);
    return NextResponse.json({ success: true, data: runs });
  } catch (error) {
    return handleERPError(error);
  }
}
