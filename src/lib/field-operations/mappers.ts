import { OutletDTO, BeatDTO, RouteDTO, VisitDTO } from "@/types/field-operations";

export function mapOutletToDTO(doc: any): OutletDTO {
  return {
    id: doc._id?.toString() || doc.outletId,
    outletId: doc.outletId,
    outletCode: doc.outletCode,
    name: doc.name,
    ownerName: doc.ownerName,
    phone: doc.phone,
    email: doc.email,
    address: doc.address,
    dealershipId: doc.dealershipId,
    businessId: doc.businessId,
    assignedSrId: doc.assignedSrId,
    latitude: doc.latitude,
    longitude: doc.longitude,
    location: doc.location || null,
    status: doc.status,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt || ""),
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt || ""),
  };
}

export function mapBeatToDTO(doc: any): BeatDTO {
  return {
    id: doc._id?.toString() || doc.beatId,
    beatId: doc.beatId,
    beatCode: doc.beatCode,
    name: doc.name,
    description: doc.description,
    dealershipId: doc.dealershipId,
    businessId: doc.businessId,
    assignedSrId: doc.assignedSrId,
    plannedVisitDays: doc.plannedVisitDays || [],
    outletIds: doc.outletIds || [],
    outletCount: (doc.outletIds || []).length,
    status: doc.status,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt || ""),
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt || ""),
  };
}

export function mapRouteToDTO(doc: any): RouteDTO {
  return {
    id: doc._id?.toString() || doc.routeId,
    routeId: doc.routeId,
    routeCode: doc.routeCode,
    name: doc.name,
    description: doc.description,
    dealershipId: doc.dealershipId,
    businessId: doc.businessId,
    beatId: doc.beatId,
    assignedSrId: doc.assignedSrId,
    outlets: (doc.outlets || []).map((o: any) => ({
      outletId: o.outletId,
      sequenceOrder: o.sequenceOrder,
      stopName: o.stopName,
      latitude: o.latitude,
      longitude: o.longitude,
    })),
    status: doc.status,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt || ""),
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt || ""),
  };
}

export function mapVisitToDTO(doc: any): VisitDTO {
  return {
    id: doc._id?.toString() || doc.visitId,
    visitId: doc.visitId,
    outletId: doc.outletId,
    dealershipId: doc.dealershipId,
    businessId: doc.businessId,
    srId: doc.srId,
    beatId: doc.beatId,
    routeId: doc.routeId,
    plannedDate: doc.plannedDate,
    status: doc.status,
    checkIn: doc.checkIn
      ? {
          timestamp:
            doc.checkIn.timestamp instanceof Date
              ? doc.checkIn.timestamp.toISOString()
              : String(doc.checkIn.timestamp || ""),
          latitude: doc.checkIn.latitude,
          longitude: doc.checkIn.longitude,
          accuracy: doc.checkIn.accuracy,
          verified: doc.checkIn.verified,
        }
      : null,
    checkOut: doc.checkOut
      ? {
          timestamp:
            doc.checkOut.timestamp instanceof Date
              ? doc.checkOut.timestamp.toISOString()
              : String(doc.checkOut.timestamp || ""),
          latitude: doc.checkOut.latitude,
          longitude: doc.checkOut.longitude,
          accuracy: doc.checkOut.accuracy,
        }
      : null,
    durationMinutes: doc.durationMinutes || 0,
    notes: doc.notes || "",
    outcome: doc.outcome,
    cancellationReason: doc.cancellationReason,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt || ""),
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt || ""),
  };
}
