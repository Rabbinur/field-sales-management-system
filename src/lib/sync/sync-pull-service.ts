import { connectToDatabase } from "@/lib/db/mongodb";
import { Beat, CashCollection, Dealership, Notification, Outlet, Product, Route, SalesTarget, Visit } from "@/models";
import { resolveTenantScope } from "@/lib/auth/tenant";
import { TargetAchievementService } from "@/lib/targets/target-achievement-service";
import { measureAsync } from "@/lib/observability/perf-metrics";
import type { AuthContext } from "@/types/auth";
import type {
  OfflineBeatDoc,
  OfflineContextDoc,
  OfflineNotificationDoc,
  OfflineOutletDoc,
  OfflineProductDoc,
  OfflineRouteDoc,
  OfflineTargetDoc,
  OfflineVisitDoc,
  OfflineCashCollectionDoc,
} from "@/types/offline";

function mapBeat(b: Record<string, unknown>, businessId: string): OfflineBeatDoc {
  const outletIds = Array.isArray(b.outletIds) ? (b.outletIds as string[]) : [];
  return {
    beatId: String(b.beatId || ""),
    businessId,
    dealershipId: String(b.dealershipId || ""),
    beatCode: String(b.beatCode || ""),
    name: String(b.name || ""),
    assignedSrId: String(b.assignedSrId || ""),
    outletIds,
    outletCount: outletIds.length,
    plannedVisitDays: Array.isArray(b.plannedVisitDays) ? (b.plannedVisitDays as string[]) : [],
    status: String(b.status || "ACTIVE"),
    isDeleted: String(b.status || "ACTIVE") !== "ACTIVE",
    updatedAt: b.updatedAt ? new Date(b.updatedAt as string | Date).toISOString() : new Date().toISOString(),
  };
}

function mapRoute(r: Record<string, unknown>, businessId: string): OfflineRouteDoc {
  const rawStops = Array.isArray(r.stops) ? (r.stops as Array<Record<string, unknown>>) : [];
  return {
    routeId: String(r.routeId || ""),
    businessId,
    dealershipId: String(r.dealershipId || ""),
    routeCode: String(r.routeCode || ""),
    name: String(r.name || ""),
    assignedSrId: String(r.assignedSrId || ""),
    beatIds: Array.isArray(r.beatIds) ? (r.beatIds as string[]) : [],
    stops: rawStops.map((s) => ({
      sequence: Number(s.sequence ?? 0),
      outletId: String(s.outletId || ""),
      outletName: String(s.outletName || ""),
      estimatedDurationMinutes: typeof s.estimatedDurationMinutes === "number" ? s.estimatedDurationMinutes : undefined,
    })),
    status: String(r.status || "ACTIVE"),
    isDeleted: String(r.status || "ACTIVE") !== "ACTIVE",
    updatedAt: r.updatedAt ? new Date(r.updatedAt as string | Date).toISOString() : new Date().toISOString(),
  };
}

function mapOutlet(o: Record<string, unknown>, businessId: string): OfflineOutletDoc {
  return {
    outletId: String(o.outletId || ""),
    businessId,
    dealershipId: String(o.dealershipId || ""),
    outletCode: String(o.outletCode || ""),
    name: String(o.name || ""),
    ownerName: String(o.ownerName || ""),
    phone: String(o.phone || ""),
    address: String(o.address || ""),
    channelType: String(o.channelType || "RETAIL"),
    assignedSrId: String(o.assignedSrId || ""),
    assignedBeatId: String(o.assignedBeatId || ""),
    notes: String(o.notes || ""),
    status: String(o.status || "ACTIVE"),
    localDirty: false,
    isDeleted: String(o.status || "ACTIVE") !== "ACTIVE",
    updatedAt: o.updatedAt ? new Date(o.updatedAt as string | Date).toISOString() : new Date().toISOString(),
  };
}

function mapVisit(v: Record<string, unknown>, businessId: string): OfflineVisitDoc {
  const checkIn = (v.checkIn as Record<string, unknown> | undefined) || {};
  const checkOut = (v.checkOut as Record<string, unknown> | undefined) || {};
  return {
    visitId: String(v.visitId || ""),
    businessId,
    dealershipId: String(v.dealershipId || ""),
    outletId: String(v.outletId || ""),
    outletName: String(v.outletName || ""),
    outletCode: String(v.outletCode || ""),
    srId: String(v.srId || ""),
    beatId: String(v.beatId || ""),
    routeId: String(v.routeId || ""),
    plannedDate: v.plannedDate ? new Date(v.plannedDate as string | Date).toISOString().slice(0, 10) : "",
    status: String(v.status || "PLANNED"),
    outcome: String(v.outcome || ""),
    notes: String(v.notes || ""),
    checkInTimestamp: checkIn.timestamp ? new Date(checkIn.timestamp as string | Date).toISOString() : "",
    checkInLatitude: typeof checkIn.latitude === "number" ? checkIn.latitude : null,
    checkInLongitude: typeof checkIn.longitude === "number" ? checkIn.longitude : null,
    checkInAccuracy: typeof checkIn.accuracy === "number" ? checkIn.accuracy : null,
    checkOutTimestamp: checkOut.timestamp ? new Date(checkOut.timestamp as string | Date).toISOString() : "",
    localOnly: false,
    localDirty: false,
    isDeleted: String(v.status || "") === "CANCELLED",
    updatedAt: v.updatedAt ? new Date(v.updatedAt as string | Date).toISOString() : new Date().toISOString(),
  };
}

function mapProduct(p: Record<string, unknown>, businessId: string): OfflineProductDoc {
  return {
    sku: String(p.sku || ""),
    businessId,
    productId: String(p.productId || p._id || ""),
    name: String(p.name || ""),
    categoryId: String(p.categoryId || "uncategorized"),
    categoryName: String(p.categoryName || ""),
    unit: String(p.unit || "PCS"),
    basePrice: Number(p.basePrice ?? 0),
    stockQuantity: Number(p.stockQuantity ?? 0),
    status: String(p.status || "ACTIVE"),
    isDeleted: String(p.status || "ACTIVE") !== "ACTIVE",
    updatedAt: p.updatedAt ? new Date(p.updatedAt as string | Date).toISOString() : new Date().toISOString(),
  };
}

function mapCashCollection(c: Record<string, unknown>, businessId: string): OfflineCashCollectionDoc {
  const status = String(c.status || "PENDING_VERIFICATION") as
    | "PENDING_VERIFICATION"
    | "VERIFIED"
    | "REJECTED";
  return {
    clientCollectionUuid: String(c.clientCollectionUuid || c.collectionId || ""),
    businessId,
    dealershipId: String(c.dealershipId || ""),
    userId: String(c.srId || ""),
    collectorName: String(c.srName || ""),
    outletId: String(c.outletId || ""),
    outletName: String(c.outletName || ""),
    erpCustomerId: String(c.erpCustomerId || ""),
    orderId: String(c.orderId || ""),
    amount: Number(c.amount ?? 0),
    paymentMethod: "cash",
    collectedAt: c.collectedAt ? new Date(c.collectedAt as string | Date).toISOString() : new Date().toISOString(),
    deviceId: String(c.deviceId || ""),
    localReceiptNumber: String(c.localReceiptNumber || ""),
    transactionReference: String(c.transactionReference || ""),
    notes: String(c.notes || ""),
    idempotencyKey: String(c.idempotencyKey || ""),
    localStatus:
      status === "VERIFIED" ? "VERIFIED" : status === "REJECTED" ? "REJECTED" : "SUBMITTED",
    syncStatus: "synced",
    serverCollectionId: String(c.serverCollectionId || c.collectionId || ""),
    officialReceiptNumber: String(c.officialReceiptNumber || c.collectionId || ""),
    erpVerificationStatus: status,
    lastError: String(c.rejectionReason || ""),
    attemptCount: 1,
    createdAt: c.createdAt ? new Date(c.createdAt as string | Date).toISOString() : new Date().toISOString(),
    updatedAt: c.updatedAt ? new Date(c.updatedAt as string | Date).toISOString() : new Date().toISOString(),
  };
}

export class SyncPullService {
  private static buildSrFilter(auth: AuthContext, srField: string): Record<string, unknown> {
    const scope = resolveTenantScope(auth);
    const filter: Record<string, unknown> = {
      businessId: scope.businessId,
      dealershipId: scope.dealershipFilter,
    };
    if (auth.role === "SALES_REPRESENTATIVE") {
      filter[srField] = auth.user.id;
    }
    return filter;
  }

  public static async bootstrap(auth: AuthContext) {
    await connectToDatabase();
    const scope = resolveTenantScope(auth);
    const nowIso = new Date().toISOString();
    const fourteenDaysAgoStr = new Date(Date.now() - 14 * 86400 * 1000).toISOString().slice(0, 10);
    const allowedDealershipIds = auth.membership.allowedDealershipIds || [];
    const dealershipId = auth.membership.dealershipId || allowedDealershipIds[0] || "";
    const dealership = dealershipId
      ? await Dealership.findOne({ businessId: scope.businessId, dealershipId }).lean()
      : null;

    const context: OfflineContextDoc = {
      userId: auth.user.id,
      businessId: scope.businessId,
      dealershipId,
      dealershipName: String((dealership as Record<string, unknown> | null)?.name || "Assigned Hub"),
      srName: auth.user.name,
      email: auth.user.email,
      role: auth.role,
      allowedDealershipIds,
      updatedAt: nowIso,
    };

    const [beatsRaw, routesRaw, outletsRaw, visitsRaw, productsRaw, targetsRaw, notifsRaw, collectionsRaw] = await Promise.all([
      Beat.find({ ...this.buildSrFilter(auth, "assignedSrId"), status: "ACTIVE" }).limit(100).lean(),
      Route.find({ ...this.buildSrFilter(auth, "assignedSrId"), status: "ACTIVE" }).limit(100).lean(),
      Outlet.find({ ...this.buildSrFilter(auth, "assignedSrId"), status: "ACTIVE" }).limit(200).lean(),
      Visit.find({ ...this.buildSrFilter(auth, "srId"), plannedDate: { $gte: fourteenDaysAgoStr } })
        .sort({ plannedDate: -1 })
        .limit(200)
        .lean(),
      Product.find({ businessId: scope.businessId, isActive: { $ne: false }, status: { $ne: "INACTIVE" } }).select("-metadata").limit(200).lean(),
      SalesTarget.find({ ...this.buildSrFilter(auth, "srId"), targetLevel: "SALES_REPRESENTATIVE", status: { $in: ["ACTIVE", "PAUSED"] } })
        .limit(50)
        .lean(),
      Notification.find({ businessId: scope.businessId, recipientUserId: auth.user.id, status: { $in: ["UNREAD", "READ"] } })
        .sort({ createdAt: -1 })
        .limit(30)
        .lean(),
      CashCollection.find({ ...this.buildSrFilter(auth, "srId") })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
    ]);

    const notifications: OfflineNotificationDoc[] = notifsRaw.map((n) => ({
      notificationId: n.notificationId,
      businessId: scope.businessId,
      recipientUserId: n.recipientUserId,
      category: n.category,
      title: n.title,
      message: n.message,
      actionUrl: n.actionUrl || "",
      status: n.status,
      isRead: Boolean(n.isRead),
      createdAt: n.createdAt ? new Date(n.createdAt).toISOString() : nowIso,
      updatedAt: n.updatedAt ? new Date(n.updatedAt).toISOString() : nowIso,
    }));

    // Bound concurrent target achievement computations in chunks of 5
    const targets: OfflineTargetDoc[] = [];
    for (let i = 0; i < targetsRaw.length; i += 5) {
      const chunk = targetsRaw.slice(i, i + 5);
      const chunkDocs = await Promise.all(
        chunk.map(async (t) => {
          const ach = await TargetAchievementService.computeTargetAchievement(t);
          return {
            targetId: t.targetId,
            targetNumber: t.targetNumber,
            businessId: scope.businessId,
            dealershipId: String(t.dealershipId || ""),
            srId: String(t.srId || ""),
            targetName: t.targetName,
            targetMetric: t.targetMetric,
            periodType: t.periodType,
            periodStart: t.periodStart,
            periodEnd: t.periodEnd,
            targetValue: t.targetValue,
            achievedValue: ach.achievedValue,
            remainingValue: ach.remainingValue,
            achievementPercentage: ach.achievementPercentage,
            unit: t.unit,
            currency: t.currency,
            status: t.status,
            isDeleted: t.status === "CANCELLED",
            computedAt: ach.computedAt,
            updatedAt: t.updatedAt ? new Date(t.updatedAt).toISOString() : nowIso,
          };
        })
      );
      targets.push(...chunkDocs);
    }

    return {
      context,
      beats: beatsRaw.map((b) => mapBeat(b as unknown as Record<string, unknown>, scope.businessId)),
      routes: routesRaw.map((r) => mapRoute(r as unknown as Record<string, unknown>, scope.businessId)),
      outlets: outletsRaw.map((o) => mapOutlet(o as unknown as Record<string, unknown>, scope.businessId)),
      visits: visitsRaw.map((v) => mapVisit(v as unknown as Record<string, unknown>, scope.businessId)),
      products: productsRaw.map((p) => mapProduct(p as unknown as Record<string, unknown>, scope.businessId)),
      targets,
      notifications,
      cashCollections: collectionsRaw.map((c) => mapCashCollection(c as unknown as Record<string, unknown>, scope.businessId)),
      checkpointCursor: nowIso,
      datasetVersion: "v1",
    };
  }

  public static async pullIncremental(auth: AuthContext, cursor?: string, limit = 100) {
    return measureAsync("sync.pullIncremental", async () => {
      await connectToDatabase();
      const scope = resolveTenantScope(auth);
      const boundedLimit = Math.min(200, Math.max(1, limit));
      const cursorDate = cursor ? new Date(cursor) : new Date(0);
      const validCursor = Number.isNaN(cursorDate.getTime()) ? new Date(0) : cursorDate;
      const updatedFilter = { updatedAt: { $gt: validCursor } };

      const [beatsRaw, routesRaw, outletsRaw, visitsRaw, productsRaw, collectionsRaw] = await Promise.all([
        Beat.find({ ...this.buildSrFilter(auth, "assignedSrId"), ...updatedFilter }).sort({ updatedAt: 1 }).limit(boundedLimit).lean(),
        Route.find({ ...this.buildSrFilter(auth, "assignedSrId"), ...updatedFilter }).sort({ updatedAt: 1 }).limit(boundedLimit).lean(),
        Outlet.find({ ...this.buildSrFilter(auth, "assignedSrId"), ...updatedFilter }).sort({ updatedAt: 1 }).limit(boundedLimit).lean(),
        Visit.find({ ...this.buildSrFilter(auth, "srId"), ...updatedFilter }).sort({ updatedAt: 1 }).limit(boundedLimit).lean(),
        Product.find({ businessId: scope.businessId, ...updatedFilter }).select("-metadata").sort({ updatedAt: 1 }).limit(boundedLimit).lean(),
        CashCollection.find({ ...this.buildSrFilter(auth, "srId"), ...updatedFilter }).sort({ updatedAt: 1 }).limit(boundedLimit).lean(),
      ]);

      const beats = beatsRaw.map((b) => mapBeat(b as unknown as Record<string, unknown>, scope.businessId));
      const routes = routesRaw.map((r) => mapRoute(r as unknown as Record<string, unknown>, scope.businessId));
      const outlets = outletsRaw.map((o) => mapOutlet(o as unknown as Record<string, unknown>, scope.businessId));
      const visits = visitsRaw.map((v) => mapVisit(v as unknown as Record<string, unknown>, scope.businessId));
      const products = productsRaw.map((p) => mapProduct(p as unknown as Record<string, unknown>, scope.businessId));
      const cashCollections = collectionsRaw.map((c) => mapCashCollection(c as unknown as Record<string, unknown>, scope.businessId));

      const allDates = [...beats, ...routes, ...outlets, ...visits, ...products, ...cashCollections]
        .map((item) => item.updatedAt)
        .sort();
      const nextCursor = allDates.length > 0 ? allDates[allDates.length - 1] : validCursor.toISOString();
      const hasMore =
        beats.length >= boundedLimit ||
        routes.length >= boundedLimit ||
        outlets.length >= boundedLimit ||
        visits.length >= boundedLimit ||
        products.length >= boundedLimit ||
        cashCollections.length >= boundedLimit;

      return {
        beats,
        routes,
        outlets,
        visits,
        products,
        cashCollections,
        nextCursor,
        hasMore,
      };
    }, { businessId: auth.membership?.businessId });
  }
}
