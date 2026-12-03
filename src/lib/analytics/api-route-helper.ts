import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { AuthError } from "@/lib/auth/errors";
import { analyticsQuerySchema } from "@/types/targets-analytics";
import type { AuthContext } from "@/types/auth";

export function handleRouteError(err: unknown, fallbackMessage: string) {
  if (err instanceof AuthError) {
    return NextResponse.json(
      { success: false, error: err.message, code: err.code },
      { status: err.statusCode }
    );
  }
  console.error(fallbackMessage, err);
  return NextResponse.json({ success: false, error: fallbackMessage }, { status: 500 });
}

export async function runAnalyticsGet(
  req: NextRequest,
  handler: (auth: AuthContext, filters: ReturnType<typeof analyticsQuerySchema.parse>) => Promise<unknown>
) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }
    const { searchParams } = new URL(req.url);
    const parsed = analyticsQuerySchema.safeParse({
      startDate: searchParams.get("startDate") || undefined,
      endDate: searchParams.get("endDate") || undefined,
      timezone: searchParams.get("timezone") || undefined,
      dealershipId: searchParams.get("dealershipId") || undefined,
      srId: searchParams.get("srId") || undefined,
      sku: searchParams.get("sku") || undefined,
      categoryId: searchParams.get("categoryId") || undefined,
      beatId: searchParams.get("beatId") || undefined,
      routeId: searchParams.get("routeId") || undefined,
      granularity: searchParams.get("granularity") || undefined,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid analytics query parameters", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = await handler(auth, parsed.data);
    return NextResponse.json({ success: true, data });
  } catch (err) {
    return handleRouteError(err, "Failed to compute analytics.");
  }
}
