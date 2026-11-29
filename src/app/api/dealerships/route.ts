import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { DealershipService } from "@/lib/dealership/service";
import {
  createDealershipSchema,
  dealershipQuerySchema,
} from "@/types/dealership";
import { validateCsrfOrigin } from "@/lib/auth/csrf";
import { AuthError } from "@/lib/auth/errors";

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json(
        { success: false, error: "Authentication required", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const rawQuery: Record<string, any> = {};

    if (searchParams.has("search")) rawQuery.search = searchParams.get("search");
    if (searchParams.has("status")) rawQuery.status = searchParams.get("status");
    if (searchParams.has("page")) rawQuery.page = searchParams.get("page");
    if (searchParams.has("limit")) rawQuery.limit = searchParams.get("limit");

    // Strict query validation (rejects invalid status or malformed pagination)
    const queryParse = dealershipQuerySchema.safeParse(rawQuery);
    if (!queryParse.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid query parameters.",
          details: queryParse.error.flatten().fieldErrors,
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const result = await DealershipService.listDealerships(auth, queryParse.data);

    return NextResponse.json({
      success: true,
      data: result.items,
      dealerships: result.items,
      pagination: result.pagination,
    });
  } catch (error: any) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { success: false, error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    console.error("List dealerships API internal error:", error);
    return NextResponse.json(
      {
        success: false,
        error: "An internal server error occurred while retrieving dealerships.",
        code: "INTERNAL_ERROR",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    // 1. CSRF Protection
    if (!validateCsrfOrigin(req)) {
      return NextResponse.json(
        { success: false, error: "Cross-site request blocked.", code: "CSRF_ERROR" },
        { status: 403 }
      );
    }

    // 2. Authentication check
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json(
        { success: false, error: "Authentication required", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }

    // 3. Safe JSON parsing (malformed JSON defense)
    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Malformed JSON payload in request body.", code: "MALFORMED_JSON" },
        { status: 400 }
      );
    }

    // 4. Strict Zod validation (mass-assignment defense)
    const parseResult = createDealershipSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Dealership validation failed.",
          details: parseResult.error.flatten().fieldErrors,
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    // 5. Create dealership through domain service
    const dealership = await DealershipService.createDealership(
      auth,
      parseResult.data
    );

    return NextResponse.json(
      { success: true, data: dealership, dealership },
      { status: 201 }
    );
  } catch (error: any) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { success: false, error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    console.error("Create dealership API internal error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || "An internal error occurred while registering the dealership.",
        code: "INTERNAL_ERROR",
      },
      { status: error.statusCode || 500 }
    );
  }
}
