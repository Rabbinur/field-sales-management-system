import { NextRequest, NextResponse } from "next/server";
import { AuthContext } from "@/types/auth";
import { AuthError, ForbiddenError } from "@/lib/auth/errors";
import { ERPIntegrationError } from "@/types/erp/errors";
import { validateCsrfOrigin } from "@/lib/auth/csrf";
import { ServiceAuthContext } from "./erp-service";

export function validateMutatingRequest(req: NextRequest): NextResponse | null {
  if (!validateCsrfOrigin(req)) {
    return NextResponse.json(
      { success: false, error: "Cross-site request forgery check failed", code: "CSRF_ERROR" },
      { status: 403 }
    );
  }
  return null;
}

export function toServiceAuth(auth: AuthContext): ServiceAuthContext {
  const businessId = auth.membership.businessId;
  if (!businessId || typeof businessId !== "string" || businessId.trim().length === 0) {
    throw new ForbiddenError("User membership is missing an authoritative organization/businessId.");
  }

  return {
    businessId,
    dealershipId: auth.membership.dealershipId,
    userId: auth.user.id,
    role: auth.role,
  };
}

export function handleERPError(error: unknown): NextResponse {
  if (error instanceof AuthError) {
    return NextResponse.json(
      { success: false, error: error.message, code: error.code },
      { status: error.statusCode }
    );
  }

  if (error instanceof ERPIntegrationError) {
    return NextResponse.json(
      {
        success: false,
        error: error.message,
        code: error.category,
        isTransient: error.isTransient,
        details: error.details,
      },
      { status: error.statusCode }
    );
  }

  const message = error instanceof Error ? error.message : "An internal server error occurred.";
  return NextResponse.json(
    { success: false, error: message, code: "INTERNAL_ERROR" },
    { status: 500 }
  );
}
