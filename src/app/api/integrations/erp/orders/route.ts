import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { requireRole } from "@/lib/auth/authorization";
import { ERPService } from "@/lib/erp/erp-service";
import { erpOrderSubmissionSchema } from "@/types/erp/schemas";
import { validateMutatingRequest, toServiceAuth, handleERPError } from "@/lib/erp/api-helpers";
import { MotherERPWorkflows } from "@/lib/erp/mother-erp-workflows";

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

    const sp = req.nextUrl.searchParams;
    const data = await MotherERPWorkflows.listOrders(auth, {
      dealershipId: sp.get("dealershipId") || undefined,
      status: sp.get("status") || undefined,
      page: sp.has("page") ? Number(sp.get("page")) : undefined,
      limit: sp.has("limit") ? Number(sp.get("limit")) : undefined,
    });
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return handleERPError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const csrfError = validateMutatingRequest(req);
    if (csrfError) return csrfError;

    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json(
        { success: false, error: "Authentication required", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);
    const serviceAuth = toServiceAuth(auth);

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid JSON request body", code: "MALFORMED_JSON" },
        { status: 400 }
      );
    }

    const parseResult = erpOrderSubmissionSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation failed for ERP order submission.",
          details: parseResult.error.flatten().fieldErrors,
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const result = await ERPService.submitOrder(serviceAuth, parseResult.data);
    return NextResponse.json({
      success: true,
      message: result.message,
      data: result,
      order: result,
    });
  } catch (error) {
    return handleERPError(error);
  }
}
