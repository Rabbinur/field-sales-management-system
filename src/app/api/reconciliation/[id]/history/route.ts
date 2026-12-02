import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { handleERPError } from "@/lib/erp/api-helpers";
import { ReconciliationService } from "@/lib/reconciliation/reconciliation-service";

export async function GET(
  _req: NextRequest,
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

    const { id } = await params;
    const record = await ReconciliationService.getReconciliationById(auth, id);
    return NextResponse.json({
      success: true,
      data: {
        id: record.id,
        reconciliationNumber: record.reconciliationNumber,
        status: record.reconciliationStatus,
        statusHistory: record.statusHistory,
        resolutionHistory: record.resolutionHistory,
      },
    });
  } catch (error) {
    return handleERPError(error);
  }
}
