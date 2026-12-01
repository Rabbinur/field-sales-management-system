import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { validateMutatingRequest, handleERPError } from "@/lib/erp/api-helpers";
import { OrderService } from "@/lib/orders/order-service";
import { createOrderSchema, orderQuerySchema } from "@/types/orders/schemas";

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json(
        { success: false, error: "Authentication required", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }

    const sp = req.nextUrl.searchParams;
    const rawQuery: Record<string, unknown> = {};
    if (sp.has("page")) rawQuery.page = sp.get("page");
    if (sp.has("limit")) rawQuery.limit = sp.get("limit");
    if (sp.has("search")) rawQuery.search = sp.get("search");
    if (sp.has("status")) rawQuery.status = sp.get("status");
    if (sp.has("dealershipId")) rawQuery.dealershipId = sp.get("dealershipId");
    if (sp.has("fromDate")) rawQuery.fromDate = sp.get("fromDate");
    if (sp.has("toDate")) rawQuery.toDate = sp.get("toDate");

    const parsed = orderQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid order query parameters.",
          details: parsed.error.flatten().fieldErrors,
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const result = await OrderService.listOrders(auth, parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    return handleERPError(error);
  }
}

export async function POST(req: NextRequest) {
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

    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Order payload validation failed.",
          details: parsed.error.flatten().fieldErrors,
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const result = await OrderService.createAndSubmitOrder(auth, parsed.data);
    return NextResponse.json(
      {
        success: true,
        isIdempotentReplay: result.isIdempotentReplay,
        data: result.order,
        order: result.order,
      },
      { status: result.httpStatus }
    );
  } catch (error) {
    return handleERPError(error);
  }
}
