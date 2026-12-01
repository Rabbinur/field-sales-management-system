import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { handleERPError } from "@/lib/erp/api-helpers";
import { CustomOrderService } from "@/lib/custom-orders/custom-order-service";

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

    const summary = await CustomOrderService.getDegradedSummary(auth);
    return NextResponse.json({ success: true, data: summary });
  } catch (error) {
    return handleERPError(error);
  }
}
