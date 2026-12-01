import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { requireRole } from "@/lib/auth/authorization";
import { toServiceAuth, handleERPError } from "@/lib/erp/api-helpers";
import { ProductService } from "@/lib/catalog/product-service";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json(
        { success: false, error: "Authentication required", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }

    requireRole(auth, [
      "MOTHER_COMPANY_ADMIN",
      "DEALERSHIP_ADMIN",
      "SALES_REPRESENTATIVE",
    ]);

    const serviceAuth = toServiceAuth(auth);
    const { id } = await params;

    const checkStockParam = req.nextUrl.searchParams.get("checkStock");
    const checkStock = checkStockParam !== "false" && checkStockParam !== "0";

    const product = await ProductService.getProductByIdOrSku(
      serviceAuth.businessId,
      id,
      {
        checkStock,
        dealershipId: serviceAuth.dealershipId,
        userId: serviceAuth.userId,
        role: serviceAuth.role,
      }
    );

    if (!product) {
      return NextResponse.json(
        { success: false, error: `Product '${id}' not found in catalog.`, code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: product,
    });
  } catch (error) {
    return handleERPError(error);
  }
}
