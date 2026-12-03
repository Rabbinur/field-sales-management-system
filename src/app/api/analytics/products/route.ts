import { NextRequest } from "next/server";
import { VisitProductAnalyticsService } from "@/lib/analytics/visit-product-analytics-service";
import { runAnalyticsGet } from "@/lib/analytics/api-route-helper";

export async function GET(req: NextRequest) {
  return runAnalyticsGet(req, (auth, filters) =>
    VisitProductAnalyticsService.getProductAnalytics(auth, filters)
  );
}
