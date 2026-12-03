import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthContext } from "@/lib/auth/context";
import { requireRole } from "@/lib/auth/authorization";
import { validateMutatingRequest, handleERPError } from "@/lib/erp/api-helpers";
import { MotherERPWorkflows } from "@/lib/erp/mother-erp-workflows";

const updateErpOrderSchema = z.object({
  items: z
    .array(
      z.object({
        sku: z.string().min(1).optional(),
        variantId: z.string().min(1).optional(),
        quantity: z.coerce.number().int().positive(),
      })
    )
    .min(1),
  notes: z.string().max(500).optional(),
  reason: z.string().max(300).optional(),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);

    const { id } = await params;
    const data = await MotherERPWorkflows.getOrder(auth, id);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return handleERPError(error);
  }
}

export async function PATCH(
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
    const parsed = updateErpOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid ERP order update payload", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const data = await MotherERPWorkflows.updateOrder(auth, id, parsed.data);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return handleERPError(error);
  }
}
