import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { requireRole } from "@/lib/auth/authorization";
import { toServiceAuth, handleERPError } from "@/lib/erp/api-helpers";
import { ProductService } from "@/lib/catalog/product-service";

export async function GET(req: NextRequest) {
  void req;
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
    const categories = await ProductService.listCategories(serviceAuth.businessId);

    return NextResponse.json({
      success: true,
      data: categories,
    });
  } catch (error) {
    return handleERPError(error);
  }
}
