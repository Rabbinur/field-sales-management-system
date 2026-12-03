import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthContext } from "@/lib/auth/context";
import { requireRole } from "@/lib/auth/authorization";
import { validateMutatingRequest, handleERPError } from "@/lib/erp/api-helpers";
import { MotherERPWorkflows } from "@/lib/erp/mother-erp-workflows";

const cancelOrderSchema = z.object({
  reason: z.string().min(3, "Cancellation reason is required").max(300),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const csrfError = validateMutatingRequest(req);
    if (csrfError) return csrfError;

    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);

    const { id } = await params;
    const body = await req.json();
    const parsed = cancelOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Cancellation reason is required", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const data = await MotherERPWorkflows.cancelOrder(auth, id, parsed.data.reason);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return handleERPError(error);
  }
}
