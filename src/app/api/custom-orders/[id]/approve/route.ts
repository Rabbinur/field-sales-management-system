import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { validateMutatingRequest, handleERPError } from "@/lib/erp/api-helpers";
import { CustomOrderService } from "@/lib/custom-orders/custom-order-service";
import { approveCustomOrderSchema } from "@/types/custom-orders/schemas";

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

    let body: unknown = {};
    try {
      const text = await req.text();
      if (text.trim().length > 0) body = JSON.parse(text);
    } catch {
      return NextResponse.json(
        { success: false, error: "Malformed JSON request body", code: "MALFORMED_JSON" },
        { status: 400 }
      );
    }

    const parsed = approveCustomOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Approve payload validation failed.",
          details: parsed.error.flatten().fieldErrors,
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const { id } = await params;
    const customOrder = await CustomOrderService.approveCustomOrder(auth, id, parsed.data);
    return NextResponse.json({ success: true, data: customOrder, customOrder });
  } catch (error) {
    return handleERPError(error);
  }
}
