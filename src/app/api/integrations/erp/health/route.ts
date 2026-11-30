import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { requireRole } from "@/lib/auth/authorization";
import { ERPService } from "@/lib/erp/erp-service";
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

    const health = await ERPService.checkHealth(serviceAuth);
    return NextResponse.json({ success: true, data: health, health });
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
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);
    const serviceAuth = toServiceAuth(auth);

    const health = await ERPService.checkHealth(serviceAuth);
    return NextResponse.json({ success: true, data: health, health });
  } catch (error) {
    return handleERPError(error);
  }
}
