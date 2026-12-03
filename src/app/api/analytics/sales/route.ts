import { NextRequest } from "next/server";
import { SalesAnalyticsService } from "@/lib/analytics/sales-analytics-service";
import { runAnalyticsGet } from "@/lib/analytics/api-route-helper";

export async function GET(req: NextRequest) {
  return runAnalyticsGet(req, async (auth, filters) => {
    const [overview, trends] = await Promise.all([
      SalesAnalyticsService.getOverview(auth, filters),
      SalesAnalyticsService.getSalesTrends(auth, filters),
    ]);
    return { overview, trends };
  });
}
