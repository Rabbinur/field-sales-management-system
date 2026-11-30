import { connectToDatabase } from "@/lib/db/mongodb";
import { Visit, Outlet, Beat, Dealership } from "@/models";
import { AuthContext } from "@/types/auth";
import { SrDashboardSummaryDTO, VisitDTO } from "@/types/field-operations";
import { ForbiddenError } from "@/lib/auth/errors";
import { mapBeatToDTO, mapVisitToDTO } from "./mappers";

export class SrDashboardService {
  public static async getSrDashboardSummary(
    auth: AuthContext,
    targetDate?: string
  ): Promise<SrDashboardSummaryDTO> {
    await connectToDatabase();

    const todayDate = targetDate || new Date().toISOString().slice(0, 10);
    const srId = auth.user.id;
    const dealershipId = auth.membership.dealershipId;

    if (!dealershipId) {
      throw new ForbiddenError("Sales Representative must be assigned to an active dealership.");
    }

    const [dealership, activeVisitDoc, todayVisitsDocs, beatsDocs] = await Promise.all([
      Dealership.findOne({ dealershipId }).select("name").lean(),
      Visit.findOne({ srId, status: "IN_PROGRESS" }).lean(),
      Visit.find({ srId, dealershipId, plannedDate: todayDate }).sort({ createdAt: 1 }).lean(),
      Beat.find({ dealershipId, assignedSrId: srId, status: "ACTIVE" }).lean(),
    ]);

    const outletIds = Array.from(
      new Set([
        ...todayVisitsDocs.map((v) => v.outletId),
        ...(activeVisitDoc ? [activeVisitDoc.outletId] : []),
      ])
    );

    const outlets = outletIds.length > 0
      ? await Outlet.find({ outletId: { $in: outletIds } }).select("outletId name outletCode address").lean()
      : [];
    const outletMap = new Map(outlets.map((o) => [o.outletId, o]));

    const todayVisits = todayVisitsDocs.map((doc) => {
      const dto = mapVisitToDTO(doc);
      const o = outletMap.get(doc.outletId);
      if (o) {
        dto.outletName = o.name;
        dto.outletCode = o.outletCode;
        dto.outletAddress = o.address;
      }
      dto.srName = auth.user.name;
      return dto;
    });

    let activeVisit: VisitDTO | null = null;
    if (activeVisitDoc) {
      activeVisit = mapVisitToDTO(activeVisitDoc);
      const o = outletMap.get(activeVisitDoc.outletId);
      if (o) {
        activeVisit.outletName = o.name;
        activeVisit.outletCode = o.outletCode;
        activeVisit.outletAddress = o.address;
      }
      activeVisit.srName = auth.user.name;
    }

    const completedCount = todayVisitsDocs.filter((v) => v.status === "COMPLETED").length;
    const inProgressCount = todayVisitsDocs.filter((v) => v.status === "IN_PROGRESS").length;
    const pendingCount = todayVisitsDocs.filter((v) => v.status === "PLANNED").length;

    const assignedBeats = beatsDocs.map((b) => mapBeatToDTO(b));

    return {
      srId,
      srName: auth.user.name,
      dealershipId,
      dealershipName: dealership?.name,
      todayDate,
      metrics: {
        todayPlannedCount: todayVisitsDocs.length,
        completedCount,
        inProgressCount,
        pendingCount,
      },
      activeVisit,
      assignedBeats,
      todayVisits,
    };
  }
}
