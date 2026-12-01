import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { handleERPError } from "@/lib/erp/api-helpers";
import { PreOrderService } from "@/lib/pre-orders/pre-order-service";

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
    const preOrder = await PreOrderService.getPreOrderById(auth, id);
    return NextResponse.json({
      success: true,
      data: {
        id: preOrder.id,
        preOrderNumber: preOrder.preOrderNumber,
        status: preOrder.status,
        erpSyncStatus: preOrder.erpSyncStatus,
        statusHistory: preOrder.statusHistory,
      },
    });
  } catch (error) {
    return handleERPError(error);
  }
}
