import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { handleERPError } from "@/lib/erp/api-helpers";
import { CustomOrderService } from "@/lib/custom-orders/custom-order-service";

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
    const customOrder = await CustomOrderService.getCustomOrderById(auth, id);
    return NextResponse.json({
      success: true,
      data: {
        id: customOrder.id,
        customOrderNumber: customOrder.customOrderNumber,
        status: customOrder.status,
        validationCertainty: customOrder.validationCertainty,
        erpSyncStatus: customOrder.erpSyncStatus,
        statusHistory: customOrder.statusHistory,
      },
    });
  } catch (error) {
    return handleERPError(error);
  }
}
