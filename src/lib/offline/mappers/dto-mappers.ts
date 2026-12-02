import type { BeatDTO, OutletDTO, RouteDTO, VisitDTO, VisitOutcome, VisitStatus } from "@/types/field-operations";
import type { OfflineBeatDoc, OfflineOutletDoc, OfflineRouteDoc, OfflineVisitDoc } from "@/types/offline";

export function offlineVisitToDTO(v: OfflineVisitDoc): VisitDTO {
  return {
    id: v.visitId,
    visitId: v.visitId,
    businessId: v.businessId,
    dealershipId: v.dealershipId,
    outletId: v.outletId,
    outletName: v.outletName,
    outletCode: v.outletCode,
    srId: v.srId,
    beatId: v.beatId || undefined,
    routeId: v.routeId || undefined,
    plannedDate: v.plannedDate,
    status: v.status as VisitStatus,
    outcome: (v.outcome || undefined) as VisitOutcome | undefined,
    notes: v.notes || "",
    durationMinutes: 0,
    checkIn: v.checkInTimestamp
      ? {
          timestamp: v.checkInTimestamp,
          latitude: v.checkInLatitude,
          longitude: v.checkInLongitude,
          accuracy: v.checkInAccuracy,
          verified: v.checkInLatitude !== null,
        }
      : undefined,
    checkOut: v.checkOutTimestamp
      ? {
          timestamp: v.checkOutTimestamp,
        }
      : undefined,
    createdAt: v.updatedAt,
    updatedAt: v.updatedAt,
  };
}

export function offlineOutletToDTO(o: OfflineOutletDoc): OutletDTO {
  return {
    id: o.outletId,
    outletId: o.outletId,
    businessId: o.businessId,
    dealershipId: o.dealershipId,
    outletCode: o.outletCode,
    name: o.name,
    ownerName: o.ownerName,
    phone: o.phone,
    address: o.address,
    assignedSrId: o.assignedSrId || undefined,
    status: o.status as OutletDTO["status"],
    createdAt: o.updatedAt,
    updatedAt: o.updatedAt,
  };
}

export function offlineBeatToDTO(b: OfflineBeatDoc): BeatDTO {
  return {
    id: b.beatId,
    beatId: b.beatId,
    businessId: b.businessId,
    dealershipId: b.dealershipId,
    beatCode: b.beatCode,
    name: b.name,
    assignedSrId: b.assignedSrId || undefined,
    outletIds: b.outletIds,
    outletCount: b.outletCount,
    plannedVisitDays: b.plannedVisitDays as BeatDTO["plannedVisitDays"],
    status: b.status as BeatDTO["status"],
    createdAt: b.updatedAt,
    updatedAt: b.updatedAt,
  };
}

export function offlineRouteToDTO(r: OfflineRouteDoc): RouteDTO {
  return {
    id: r.routeId,
    routeId: r.routeId,
    businessId: r.businessId,
    dealershipId: r.dealershipId,
    routeCode: r.routeCode,
    name: r.name,
    assignedSrId: r.assignedSrId || undefined,
    beatId: r.beatIds[0],
    outlets: r.stops.map((s) => ({
      outletId: s.outletId,
      outletName: s.outletName,
      sequenceOrder: s.sequence,
    })),
    status: r.status as RouteDTO["status"],
    createdAt: r.updatedAt,
    updatedAt: r.updatedAt,
  };
}
