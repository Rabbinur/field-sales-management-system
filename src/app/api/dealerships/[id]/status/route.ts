import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { DealershipService } from "@/lib/dealership/service";
import { changeDealershipStatusSchema } from "@/types/dealership";
import { validateCsrfOrigin } from "@/lib/auth/csrf";
import { AuthError } from "@/lib/auth/errors";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

    const { id: dealershipId } = await context.params;
    if (!dealershipId || typeof dealershipId !== "string" || !dealershipId.trim()) {
      return NextResponse.json(
        { success: false, error: "Invalid dealership ID parameter.", code: "VALIDATION_ERROR" },
        { status: 400 }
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

    // 4. Strict Zod validation (mandatory audit reason, strict fields)
    const parseResult = changeDealershipStatusSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Status transition validation failed.",
          details: parseResult.error.flatten().fieldErrors,
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    // 5. Change status via domain service
    const dealership = await DealershipService.changeDealershipStatus(
      auth,
      dealershipId.trim(),
      parseResult.data
    );

    return NextResponse.json({
      success: true,
      data: dealership,
      dealership,
      message: `Dealership status updated to ${dealership.status}`,
    });
  } catch (error: any) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { success: false, error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    console.error("Change status API internal error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || "An internal error occurred while changing dealership status.",
        code: "INTERNAL_ERROR",
      },
      { status: error.statusCode || 500 }
    );
  }
}
