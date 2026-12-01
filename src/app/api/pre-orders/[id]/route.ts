import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { validateMutatingRequest, handleERPError } from "@/lib/erp/api-helpers";
import { PreOrderService } from "@/lib/pre-orders/pre-order-service";
import { updatePreOrderSchema } from "@/types/pre-orders/schemas";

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
    return NextResponse.json({ success: true, data: preOrder, preOrder });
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

    const parsed = updatePreOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Pre-order update validation failed.",
          details: parsed.error.flatten().fieldErrors,
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const { id } = await params;
    const updated = await PreOrderService.updatePreOrder(auth, id, parsed.data);
    return NextResponse.json({ success: true, data: updated, preOrder: updated });
  } catch (error) {
    return handleERPError(error);
  }
}
