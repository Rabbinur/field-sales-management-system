import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { requireRole } from "@/lib/auth/authorization";
import { validateMutatingRequest, toServiceAuth, handleERPError } from "@/lib/erp/api-helpers";
import { CatalogSyncService } from "@/lib/catalog/sync-service";
import { triggerSyncSchema } from "@/types/catalog/schemas";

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
    const syncStatus = await CatalogSyncService.getSyncStatus(serviceAuth.businessId);

    return NextResponse.json({
      success: true,
      data: syncStatus,
    });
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

    // Manual sync triggers restricted to administrative roles
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);

    const serviceAuth = toServiceAuth(auth);

    let body: unknown = {};
    try {
      const text = await req.text();
      if (text.trim().length > 0) {
        body = JSON.parse(text);
      }
    } catch {
      return NextResponse.json(
        { success: false, error: "Malformed JSON body", code: "MALFORMED_JSON" },
        { status: 400 }
      );
    }

    const parseResult = triggerSyncSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid trigger sync parameters.",
          details: parseResult.error.flatten().fieldErrors,
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const syncRecord = await CatalogSyncService.syncProducts({
      businessId: serviceAuth.businessId,
      dealershipId: serviceAuth.dealershipId || parseResult.data.dealershipId,
      triggeredBy: serviceAuth.userId,
    });

    return NextResponse.json({
      success: true,
      message: "Catalog synchronized successfully from authoritative ERP.",
      data: syncRecord,
    });
  } catch (error) {
    return handleERPError(error);
  }
}
