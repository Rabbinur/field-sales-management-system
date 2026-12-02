import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { validateMutatingRequest, handleERPError } from "@/lib/erp/api-helpers";
import { ReconciliationService } from "@/lib/reconciliation/reconciliation-service";
import { ReconciliationEngine } from "@/lib/reconciliation/reconciliation-engine";
import { triggerReconciliationSchema } from "@/types/reconciliation/schemas";

function isAuthorizedCronSecret(provided: string | null): boolean {
  const configured = process.env.RECONCILIATION_CRON_SECRET || process.env.CRON_SECRET;
  if (!configured || !provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(configured);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  try {
    const cronHeader = req.headers.get("x-reconciliation-secret");
    if (cronHeader) {
      if (!isAuthorizedCronSecret(cronHeader)) {
        return NextResponse.json(
          { success: false, error: "Invalid reconciliation job secret.", code: "UNAUTHORIZED" },
          { status: 401 }
        );
      }

      let cronBody: { businessId?: string; dealershipId?: string; batchSize?: number } = {};
      try {
        cronBody = await req.json();
      } catch {
        return NextResponse.json(
          { success: false, error: "Malformed JSON request body", code: "MALFORMED_JSON" },
          { status: 400 }
        );
      }

      if (!cronBody.businessId || typeof cronBody.businessId !== "string") {
        return NextResponse.json(
          { success: false, error: "businessId is required for scheduled run.", code: "VALIDATION_ERROR" },
          { status: 400 }
        );
      }

      const run = await ReconciliationEngine.runReconciliation({
        businessId: cronBody.businessId,
        dealershipId: cronBody.dealershipId,
        triggerType: "SCHEDULED",
        triggeredBy: "SCHEDULER",
        batchSize: cronBody.batchSize || 25,
      });
      return NextResponse.json({ success: true, data: run });
    }

    const csrfError = validateMutatingRequest(req);
    if (csrfError) return csrfError;

    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json(
        { success: false, error: "Authentication required", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }

    let body: unknown = {};
    try {
      const text = await req.text();
      if (text.trim().length > 0) body = JSON.parse(text);
    } catch {
      return NextResponse.json(
        { success: false, error: "Malformed JSON request body", code: "MALFORMED_JSON" },
        { status: 400 }
      );
    }

    const parsed = triggerReconciliationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid reconciliation run parameters.",
          details: parsed.error.flatten().fieldErrors,
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const run = await ReconciliationService.triggerManualRun(auth, parsed.data);
    return NextResponse.json({ success: true, data: run });
  } catch (error) {
    return handleERPError(error);
  }
}
