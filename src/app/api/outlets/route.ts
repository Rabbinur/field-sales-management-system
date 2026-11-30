import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { FieldOperationsService } from "@/lib/field-operations/service";
import { createOutletSchema, outletQuerySchema } from "@/types/field-operations";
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
    if (searchParams.has("dealershipId")) rawQuery.dealershipId = searchParams.get("dealershipId");
    if (searchParams.has("assignedSrId")) rawQuery.assignedSrId = searchParams.get("assignedSrId");
    if (searchParams.has("page")) rawQuery.page = searchParams.get("page");
    if (searchParams.has("limit")) rawQuery.limit = searchParams.get("limit");

    const queryParse = outletQuerySchema.safeParse(rawQuery);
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

    const result = await FieldOperationsService.listOutlets(auth, queryParse.data);

    return NextResponse.json({
      success: true,
      data: result.items,
      outlets: result.items,
      pagination: result.pagination,
    });
  } catch (error: any) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { success: false, error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    console.error("List outlets API error:", error);
    return NextResponse.json(
      { success: false, error: "An internal server error occurred.", code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!validateCsrfOrigin(req)) {
      return NextResponse.json(
        { success: false, error: "Cross-site request forgery check failed", code: "CSRF_ERROR" },
        { status: 403 }
      );
    }

    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json(
        { success: false, error: "Authentication required", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid JSON body", code: "MALFORMED_JSON" },
        { status: 400 }
      );
    }

    const parseResult = createOutletSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation failed for outlet registration.",
          details: parseResult.error.flatten().fieldErrors,
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const outlet = await FieldOperationsService.createOutlet(auth, parseResult.data);

    return NextResponse.json(
      {
        success: true,
        message: "Outlet successfully registered.",
        data: outlet,
        outlet,
      },
      { status: 201 }
    );
  } catch (error: any) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { success: false, error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    console.error("Create outlet API error:", error);
    return NextResponse.json(
      { success: false, error: "An internal server error occurred.", code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}
