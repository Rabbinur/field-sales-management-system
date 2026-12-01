import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { validateMutatingRequest, handleERPError } from "@/lib/erp/api-helpers";
import { CustomOrderService } from "@/lib/custom-orders/custom-order-service";
import { updateCustomOrderSchema } from "@/types/custom-orders/schemas";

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
    return NextResponse.json({ success: true, data: customOrder, customOrder });
  } catch (error) {
    return handleERPError(error);
  }
}

export async function PATCH(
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

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Malformed JSON request body", code: "MALFORMED_JSON" },
        { status: 400 }
      );
    }

    const parsed = updateCustomOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Custom-order update validation failed.",
          details: parsed.error.flatten().fieldErrors,
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const { id } = await params;
    const updated = await CustomOrderService.updateCustomOrder(auth, id, parsed.data);
    return NextResponse.json({ success: true, data: updated, customOrder: updated });
  } catch (error) {
    return handleERPError(error);
  }
}
