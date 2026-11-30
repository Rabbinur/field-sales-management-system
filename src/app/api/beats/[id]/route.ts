import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { FieldOperationsService } from "@/lib/field-operations/service";
import { updateBeatSchema } from "@/types/field-operations";
import { validateCsrfOrigin } from "@/lib/auth/csrf";
import { AuthError } from "@/lib/auth/errors";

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
    const beat = await FieldOperationsService.getBeatById(auth, id);

    return NextResponse.json({
      success: true,
      data: beat,
      beat,
    });
  } catch (error: any) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { success: false, error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    console.error("Get beat by ID API error:", error);
    return NextResponse.json(
      { success: false, error: "An internal server error occurred.", code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

async function handleUpdateBeat(req: NextRequest, id: string) {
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

    const parseResult = updateBeatSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation failed for beat update.",
          details: parseResult.error.flatten().fieldErrors,
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const updated = await FieldOperationsService.updateBeat(auth, id, parseResult.data);

    return NextResponse.json({
      success: true,
      message: "Beat successfully updated.",
      data: updated,
      beat: updated,
    });
  } catch (error: any) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { success: false, error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    console.error("Update beat API error:", error);
    return NextResponse.json(
      { success: false, error: "An internal server error occurred.", code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  return handleUpdateBeat(req, id);
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  return handleUpdateBeat(req, id);
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

    const { id } = await params;
    const result = await FieldOperationsService.deleteBeat(auth, id);

    return NextResponse.json({
      success: true,
      message: result.message,
    });
  } catch (error: any) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { success: false, error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    console.error("Delete beat API error:", error);
    return NextResponse.json(
      { success: false, error: "An internal server error occurred.", code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}
