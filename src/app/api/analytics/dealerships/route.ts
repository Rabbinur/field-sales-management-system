import { NextRequest } from "next/server";
import { ComparisonAnalyticsService } from "@/lib/analytics/comparison-analytics-service";
import { runAnalyticsGet } from "@/lib/analytics/api-route-helper";

export async function GET(req: NextRequest) {
  return runAnalyticsGet(req, (auth, filters) =>
    ComparisonAnalyticsService.getDealershipComparison(auth, filters)
  );
}
