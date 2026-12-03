import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { requireRole } from "@/lib/auth/authorization";
import { ERPService } from "@/lib/erp/erp-service";
import { erpCustomerQuerySchema } from "@/types/erp/schemas";
import { z } from "zod";
import { validateMutatingRequest, toServiceAuth, handleERPError } from "@/lib/erp/api-helpers";
import { MotherERPWorkflows } from "@/lib/erp/mother-erp-workflows";

const createCustomerSchema = z.object({
  name: z.string().min(2).max(120),
  shopName: z.string().min(2).max(150),
  phone: z.string().min(6).max(30),
  address: z.string().max(300).optional(),
  creditLimit: z.coerce.number().min(0).optional(),
  dealershipId: z.string().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json(
        { success: false, error: "Authentication required", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);
    const serviceAuth = toServiceAuth(auth);

    const { searchParams } = new URL(req.url);
    const validateId = searchParams.get("validateId");

    if (validateId) {
      const validation = await ERPService.validateCustomer(serviceAuth, validateId);
      return NextResponse.json({ success: true, data: validation, validation });
    }

    const rawQuery: Record<string, unknown> = {};
    if (searchParams.has("search")) rawQuery.search = searchParams.get("search");
    if (searchParams.has("customerCode")) rawQuery.customerCode = searchParams.get("customerCode");
    if (searchParams.has("phone")) rawQuery.phone = searchParams.get("phone");
    if (searchParams.has("limit")) rawQuery.limit = Number(searchParams.get("limit"));

    const queryParse = erpCustomerQuerySchema.safeParse(rawQuery);
    if (!queryParse.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid customer query parameters.",
          details: queryParse.error.flatten().fieldErrors,
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const customers = await ERPService.searchCustomers(serviceAuth, queryParse.data);
    return NextResponse.json({ success: true, data: customers, items: customers });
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
      return NextResponse.json(
        { success: false, error: "Authentication required", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);

    const body = await req.json();
    const parsed = createCustomerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid customer payload", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const result = await MotherERPWorkflows.createCustomer(auth, parsed.data);
    return NextResponse.json(
      { success: true, data: result, customer: result },
      { status: result.isNew ? 201 : 200 }
    );
  } catch (error) {
    return handleERPError(error);
  }
}
