import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthContext } from "@/lib/auth/context";
import { requireRole } from "@/lib/auth/authorization";
import { validateMutatingRequest, handleERPError } from "@/lib/erp/api-helpers";
import { MotherERPWorkflows } from "@/lib/erp/mother-erp-workflows";

const updateCustomerSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  shopName: z.string().min(2).max(150).optional(),
  phone: z.string().min(6).max(30).optional(),
  address: z.string().max(300).optional(),
  creditLimit: z.coerce.number().min(0).optional(),
  dealershipId: z.string().optional(),
});

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);

    const { id } = await params;
    const dealershipId = req.nextUrl.searchParams.get("dealershipId") || undefined;
    const data = await MotherERPWorkflows.getCustomerProfile(auth, id, dealershipId);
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
    const parsed = updateCustomerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid customer update payload", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const data = await MotherERPWorkflows.updateCustomer(auth, id, parsed.data);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return handleERPError(error);
  }
}
