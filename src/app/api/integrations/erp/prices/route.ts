import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { requireRole } from "@/lib/auth/authorization";
import { ERPService } from "@/lib/erp/erp-service";
import { erpPriceRequestSchema } from "@/types/erp/schemas";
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
    const customerTier = searchParams.get("customerTier") || undefined;
    const quantity = searchParams.has("quantity") ? Number(searchParams.get("quantity")) : undefined;

    const parseResult = erpPriceRequestSchema.safeParse({ sku, customerTier, quantity });
    if (!parseResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid price query parameters. 'sku' is required.",
          details: parseResult.error.flatten().fieldErrors,
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const price = await ERPService.getPrice(serviceAuth, parseResult.data);
    return NextResponse.json({ success: true, data: price, price });
  } catch (error) {
    return handleERPError(error);
  }
}
