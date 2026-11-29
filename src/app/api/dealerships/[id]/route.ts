import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { DealershipService } from "@/lib/dealership/service";
import { updateDealershipSchema } from "@/types/dealership";
import { validateCsrfOrigin } from "@/lib/auth/csrf";
import { AuthError } from "@/lib/auth/errors";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json(
        { success: false, error: "Authentication required", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    if (!id || typeof id !== "string" || !id.trim()) {
      return NextResponse.json(
        { success: false, error: "Invalid dealership ID parameter.", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const dealership = await DealershipService.getDealershipById(auth, id.trim());

    return NextResponse.json({
      success: true,
      data: dealership,
      dealership,
    });
  } catch (error: any) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { success: false, error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    console.error("Get dealership API internal error:", error);
    return NextResponse.json(
      {
        success: false,
        error: "An internal server error occurred while retrieving dealership details.",
        code: "INTERNAL_ERROR",
      },
      { status: 500 }
    );
  }
}

export async function PUT(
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

    // 4. Strict Zod validation (mass-assignment and empty payload defense)
    const parseResult = updateDealershipSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Dealership update validation failed.",
          details: parseResult.error.flatten().fieldErrors,
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    // 5. Update via domain service
    const dealership = await DealershipService.updateDealership(
      auth,
      dealershipId.trim(),
      parseResult.data
    );

    return NextResponse.json({
      success: true,
      data: dealership,
      dealership,
    });
  } catch (error: any) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { success: false, error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    console.error("Update dealership API internal error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || "An internal error occurred while updating the dealership.",
        code: "INTERNAL_ERROR",
      },
      { status: error.statusCode || 500 }
    );
  }
}
