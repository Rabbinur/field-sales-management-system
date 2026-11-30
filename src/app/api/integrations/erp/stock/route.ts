import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { requireRole } from "@/lib/auth/authorization";
import { ERPService } from "@/lib/erp/erp-service";
import { erpStockRequestSchema } from "@/types/erp/schemas";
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
    const sku = searchParams.get("sku") || "";
    const warehouseId = searchParams.get("warehouseId") || undefined;

    const parseResult = erpStockRequestSchema.safeParse({ sku, warehouseId });
    if (!parseResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid stock query parameters. 'sku' is required.",
          details: parseResult.error.flatten().fieldErrors,
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const stock = await ERPService.getStock(serviceAuth, parseResult.data);
    return NextResponse.json({ success: true, data: stock, stock });
  } catch (error) {
    return handleERPError(error);
  }
}
