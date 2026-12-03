import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { getConnectionState } from "@/lib/db/mongodb";
import { getPerfSnapshot } from "@/lib/observability/perf-metrics";
import { tenantCache } from "@/lib/cache/tenant-cache";

const ALLOWED_ROLES = new Set(["ADMIN", "BUSINESS_ADMIN"]);

export async function GET() {
  const auth = await getAuthContext();
  if (!auth) {
    return NextResponse.json(
      { success: false, error: "Authentication required" },
      { status: 401 }
    );
  }

  if (!ALLOWED_ROLES.has(auth.role)) {
    return NextResponse.json(
      { success: false, error: "Forbidden: administrator access required" },
      { status: 403 }
    );
  }

  const mem = process.memoryUsage();
  const snapshot = getPerfSnapshot();

  return NextResponse.json({
    success: true,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    dbState: getConnectionState(),
    cacheEntries: tenantCache.size(),
    memory: {
      rssMb: Math.round((mem.rss / 1024 / 1024) * 100) / 100,
      heapUsedMb: Math.round((mem.heapUsed / 1024 / 1024) * 100) / 100,
      heapTotalMb: Math.round((mem.heapTotal / 1024 / 1024) * 100) / 100,
    },
    metrics: snapshot,
  });
}
