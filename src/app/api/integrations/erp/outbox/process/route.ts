import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { requireRole } from "@/lib/auth/authorization";
import { ERPService } from "@/lib/erp/erp-service";
import { validateMutatingRequest, toServiceAuth, handleERPError } from "@/lib/erp/api-helpers";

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
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);
    const serviceAuth = toServiceAuth(auth);

    let batchSize = 10;
    try {
      const body = await req.json();
      if (typeof body?.batchSize === "number") {
        batchSize = Math.min(50, Math.max(1, body.batchSize));
      }
    } catch {
      // Body is optional
    }

    const workerId = `worker-${Date.now()}`;
    const result = await ERPService.processOutboxBatch(serviceAuth, workerId, batchSize);

    return NextResponse.json({
      success: true,
      message: `Outbox batch execution completed. Processed: ${result.processed}, Succeeded: ${result.succeeded}, Failed: ${result.failed}`,
      result,
    });
  } catch (error) {
    return handleERPError(error);
  }
}
