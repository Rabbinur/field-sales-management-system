import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";

export async function GET() {
  const auth = await getAuthContext();
  return NextResponse.json(
    {
      success: true,
      reachable: true,
      authenticated: Boolean(auth),
      serverTime: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
