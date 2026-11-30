import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { requireRole } from "@/lib/auth/authorization";
import { ERPService } from "@/lib/erp/erp-service";
import { updateERPConfigSchema } from "@/types/erp/schemas";
import { validateMutatingRequest, toServiceAuth, handleERPError } from "@/lib/erp/api-helpers";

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
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);
    const serviceAuth = toServiceAuth(auth);

    const config = await ERPService.getConfig(serviceAuth.businessId, serviceAuth.dealershipId);
    return NextResponse.json({ success: true, data: config, config });
  } catch (error) {
    return handleERPError(error);
  }
}

export async function PUT(req: NextRequest) {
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
    // Only MOTHER_COMPANY_ADMIN can update integration credentials & configuration
    requireRole(auth, ["MOTHER_COMPANY_ADMIN"]);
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

    const parseResult = updateERPConfigSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation failed for ERP configuration update.",
          details: parseResult.error.flatten().fieldErrors,
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const updated = await ERPService.updateConfig(
      serviceAuth.businessId,
      parseResult.data,
      serviceAuth.dealershipId
    );

    return NextResponse.json({
      success: true,
      message: "ERP integration configuration updated successfully.",
      data: updated,
      config: updated,
    });
  } catch (error) {
    return handleERPError(error);
  }
}
