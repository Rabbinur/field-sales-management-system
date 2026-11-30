import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { requireRole } from "@/lib/auth/authorization";
import { ERPService } from "@/lib/erp/erp-service";
import { erpProductQuerySchema } from "@/types/erp/schemas";
import { toServiceAuth, handleERPError } from "@/lib/erp/api-helpers";

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json(
        { success: false, error: "Authentication required", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);
    const serviceAuth = toServiceAuth(auth);

    const { searchParams } = new URL(req.url);
    const rawQuery: Record<string, unknown> = {};

    if (searchParams.has("cursor")) rawQuery.cursor = searchParams.get("cursor");
    if (searchParams.has("limit")) rawQuery.limit = Number(searchParams.get("limit"));
    if (searchParams.has("search")) rawQuery.search = searchParams.get("search");
    if (searchParams.has("category")) rawQuery.category = searchParams.get("category");

    const queryParse = erpProductQuerySchema.safeParse(rawQuery);
    if (!queryParse.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid product query parameters.",
          details: queryParse.error.flatten().fieldErrors,
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const result = await ERPService.listProducts(serviceAuth, queryParse.data);
    return NextResponse.json({
      success: true,
      data: result.items,
      items: result.items,
      nextCursor: result.nextCursor,
      hasMore: result.hasMore,
      total: result.total,
    });
  } catch (error) {
    return handleERPError(error);
  }
}
