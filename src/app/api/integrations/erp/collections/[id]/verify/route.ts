import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { requireRole } from "@/lib/auth/authorization";
import { validateMutatingRequest, handleERPError } from "@/lib/erp/api-helpers";
import { MotherERPWorkflows } from "@/lib/erp/mother-erp-workflows";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const csrfError = validateMutatingRequest(req);
    if (csrfError) return csrfError;

    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }
    // Strictly restrict verification to Admin / Manager roles — never SALES_REPRESENTATIVE
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);

    const { id } = await params;
    const data = await MotherERPWorkflows.verifyCollection(auth, id);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return handleERPError(error);
  }
}
