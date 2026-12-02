import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { validateMutatingRequest, handleERPError } from "@/lib/erp/api-helpers";
import { ReconciliationService } from "@/lib/reconciliation/reconciliation-service";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

    const { id } = await params;
    const run = await ReconciliationService.retryDiscrepancy(auth, id);
    return NextResponse.json({ success: true, data: run });
  } catch (error) {
    return handleERPError(error);
  }
}
