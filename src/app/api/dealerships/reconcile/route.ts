import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthContext } from "@/lib/auth/context";
import { requireRole } from "@/lib/auth/authorization";
import { validateCsrfOrigin } from "@/lib/auth/csrf";
import { DealershipService } from "@/lib/dealership/service";
import { ForbiddenError, UnauthorizedError } from "@/lib/auth/errors";

const reconcilePayloadSchema = z
  .object({
    dealershipId: z.string().trim().min(1, "Dealership ID cannot be empty").optional(),
  })
  .strict();

/**
 * GET /api/dealerships/reconcile
 * Secure operational entry point to list pending, failed, or in-progress recovery records.
 * - Restricted strictly to MOTHER_COMPANY_ADMIN.
 * - Enforces authoritative businessId from verified server context.
 * - Returns safe DTOs without leaking internal technical traces to ordinary views.
 */
export async function GET() {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json(
        { success: false, error: "Authentication required", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }
    requireRole(auth, ["MOTHER_COMPANY_ADMIN"]);

    const businessId = auth.membership?.businessId;
    if (!businessId || !businessId.trim()) {
      return NextResponse.json(
        { success: false, error: "Missing authoritative organization context." },
        { status: 403 }
      );
    }

    const records = await DealershipService.listPendingRecoveries(businessId.trim());

    // Safe DTO serialization
    const safeRecords = records.map((r) => ({
      id: r._id,
      dealershipId: r.dealershipId,
      cleanupStatus: r.cleanupStatus,
      attemptCount: r.attemptCount,
      failureReason: r.failureReason,
      lastAttemptedAt: r.lastAttemptedAt,
      createdAt: r.createdAt,
    }));

    return NextResponse.json({
      success: true,
      data: safeRecords,
      count: safeRecords.length,
    });
  } catch (error: any) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 403 });
    }
    console.error("GET /api/dealerships/reconcile error:", error);
    return NextResponse.json(
      { success: false, error: "An unexpected error occurred while listing recovery records." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/dealerships/reconcile
 * Secure operational entry point to execute bounded, retry-safe recovery reconciliation.
 * - Restricted strictly to MOTHER_COMPANY_ADMIN.
 * - Validates CSRF origin.
 * - Enforces authoritative businessId from verified server context.
 * - Can reconcile a single dealership or a bounded batch of pending records.
 */
export async function POST(req: NextRequest) {
  try {
    if (!validateCsrfOrigin(req)) {
      return NextResponse.json(
        { success: false, error: "Cross-site request blocked." },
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
    requireRole(auth, ["MOTHER_COMPANY_ADMIN"]);

    const businessId = auth.membership?.businessId;
    if (!businessId || !businessId.trim()) {
      return NextResponse.json(
        { success: false, error: "Missing authoritative organization context." },
        { status: 403 }
      );
    }

    let body: any = {};
    try {
      const text = await req.text();
      if (text && text.trim()) {
        body = JSON.parse(text);
      }
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid JSON payload provided.", code: "MALFORMED_JSON" },
        { status: 400 }
      );
    }

    const parseResult = reconcilePayloadSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation failed.",
          details: parseResult.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { dealershipId } = parseResult.data;
    const cleanBusinessId = businessId.trim();

    if (dealershipId) {
      const result = await DealershipService.reconcileDealershipCleanup(
        dealershipId,
        cleanBusinessId
      );
      return NextResponse.json({
        success: result.success,
        data: result,
      });
    }

    // Bounded batch reconciliation (capped at 10 items per invocation)
    const pending = await DealershipService.listPendingRecoveries(cleanBusinessId);
    const batch = pending.slice(0, 10);
    const results = [];

    for (const record of batch) {
      const res = await DealershipService.reconcileDealershipCleanup(
        record.dealershipId,
        cleanBusinessId
      );
      results.push(res);
    }

    return NextResponse.json({
      success: true,
      data: {
        processedCount: results.length,
        results,
      },
    });
  } catch (error: any) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 403 });
    }
    console.error("POST /api/dealerships/reconcile error:", error);
    return NextResponse.json(
      { success: false, error: "An unexpected error occurred during reconciliation." },
      { status: 500 }
    );
  }
}
