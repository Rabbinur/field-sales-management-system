import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { requireRole } from "@/lib/auth/authorization";
import { toServiceAuth, handleERPError } from "@/lib/erp/api-helpers";
import { ProductService } from "@/lib/catalog/product-service";
import { catalogProductQuerySchema } from "@/types/catalog/schemas";

export async function GET(req: NextRequest) {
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
    const searchParams = req.nextUrl.searchParams;

    const queryParams: Record<string, unknown> = {};
    if (searchParams.has("page")) queryParams.page = searchParams.get("page");
    if (searchParams.has("limit")) queryParams.limit = searchParams.get("limit");
    if (searchParams.has("search")) queryParams.search = searchParams.get("search");
    if (searchParams.has("category")) queryParams.category = searchParams.get("category");
    if (searchParams.has("status")) queryParams.status = searchParams.get("status");
    if (searchParams.has("inStockOnly")) queryParams.inStockOnly = searchParams.get("inStockOnly");
    if (searchParams.has("dealershipId")) queryParams.dealershipId = searchParams.get("dealershipId");

    const parseResult = catalogProductQuerySchema.safeParse(queryParams);
    if (!parseResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid query parameters.",
          details: parseResult.error.flatten().fieldErrors,
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const response = await ProductService.listProducts(
      serviceAuth.businessId,
      parseResult.data,
      {
        dealershipId: serviceAuth.dealershipId || parseResult.data.dealershipId,
        userId: serviceAuth.userId,
        role: serviceAuth.role,
      }
    );

    return NextResponse.json(response);
  } catch (error) {
    return handleERPError(error);
  }
}
