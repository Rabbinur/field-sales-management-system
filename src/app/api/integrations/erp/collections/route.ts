import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthContext } from "@/lib/auth/context";
import { requireRole } from "@/lib/auth/authorization";
import { validateMutatingRequest, handleERPError } from "@/lib/erp/api-helpers";
import { MotherERPWorkflows } from "@/lib/erp/mother-erp-workflows";

const recordCollectionSchema = z.object({
  orderId: z.string().optional(),
  customerId: z.string().optional(),
  dealershipId: z.string().optional(),
  amount: z.coerce.number().positive("Amount must be positive"),
  paymentMethod: z.enum(["cash"]).default("cash"),
  transactionReference: z.string().max(120).optional(),
  notes: z.string().max(300).optional(),
  idempotencyKey: z.string().min(8, "Idempotency key is required"),
});

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);

    const sp = req.nextUrl.searchParams;
    const data = await MotherERPWorkflows.listCollections(auth, {
      customerId: sp.get("customerId") || undefined,
      orderId: sp.get("orderId") || undefined,
      dealershipId: sp.get("dealershipId") || undefined,
    });
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return handleERPError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const csrfError = validateMutatingRequest(req);
    if (csrfError) return csrfError;

    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);

    const body = await req.json();
    const parsed = recordCollectionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid collection payload", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    if (!parsed.data.orderId && !parsed.data.customerId) {
      return NextResponse.json(
        { success: false, error: "Either orderId or customerId is required" },
        { status: 400 }
      );
    }

    const data = await MotherERPWorkflows.recordCollection(auth, parsed.data);
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (error) {
    return handleERPError(error);
  }
}
