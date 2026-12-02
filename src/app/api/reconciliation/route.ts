import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { handleERPError } from "@/lib/erp/api-helpers";
import { ReconciliationService } from "@/lib/reconciliation/reconciliation-service";
import { reconciliationQuerySchema } from "@/types/reconciliation/schemas";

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
    const rawQuery: Record<string, unknown> = {};
    if (sp.has("page")) rawQuery.page = sp.get("page");
    if (sp.has("limit")) rawQuery.limit = sp.get("limit");
    if (sp.has("search")) rawQuery.search = sp.get("search");
    if (sp.has("status")) rawQuery.status = sp.get("status");
    if (sp.has("severity")) rawQuery.severity = sp.get("severity");
    if (sp.has("sourceType")) rawQuery.sourceType = sp.get("sourceType");
    if (sp.has("dealershipId")) rawQuery.dealershipId = sp.get("dealershipId");

    const parsed = reconciliationQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid reconciliation query parameters.",
          details: parsed.error.flatten().fieldErrors,
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const result = await ReconciliationService.listReconciliations(auth, parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    return handleERPError(error);
  }
}
