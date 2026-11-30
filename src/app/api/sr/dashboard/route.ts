import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { FieldOperationsService } from "@/lib/field-operations/service";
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
    const date = searchParams.get("date") || undefined;

    const summary = await FieldOperationsService.getSrDashboardSummary(auth, date);

    return NextResponse.json({
      success: true,
      data: summary,
      summary,
    });
  } catch (error: any) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { success: false, error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    console.error("SR dashboard API error:", error);
    return NextResponse.json(
      { success: false, error: "An internal server error occurred.", code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}
