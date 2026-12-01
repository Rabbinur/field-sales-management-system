import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { handleERPError } from "@/lib/erp/api-helpers";
import { OrderService } from "@/lib/orders/order-service";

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
    const order = await OrderService.getOrderById(auth, id);

    if (!order) {
      return NextResponse.json(
        { success: false, error: `Order '${id}' not found.`, code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        erpSyncStatus: order.erpSyncStatus,
        erpOrderId: order.erpOrderId,
        erpMessage: order.erpMessage,
        failureReason: order.failureReason,
        submittedAt: order.submittedAt,
        erpAcceptedAt: order.erpAcceptedAt,
        timeline: order.timeline,
      },
    });
  } catch (error) {
    return handleERPError(error);
  }
}
