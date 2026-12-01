import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { handleERPError } from "@/lib/erp/api-helpers";
import { PreOrderService } from "@/lib/pre-orders/pre-order-service";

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

    const summary = await PreOrderService.getPreOrderSummary(auth);
    return NextResponse.json({ success: true, data: summary });
  } catch (error) {
    return handleERPError(error);
  }
}
