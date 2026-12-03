import { NextRequest } from "next/server";
import { TargetService } from "@/lib/targets/target-service";
import { runAnalyticsGet } from "@/lib/analytics/api-route-helper";

export async function GET(req: NextRequest) {
  return runAnalyticsGet(req, async (auth, filters) => {
    const res = await TargetService.listTargets(auth, {
      dealershipId: filters.dealershipId,
      srId: filters.srId,
      status: "ACTIVE",
      page: 1,
      limit: 50,
    });
    return res.targets;
  });
}
