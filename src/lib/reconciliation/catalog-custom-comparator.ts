import { CustomOrderDocument } from "@/models/custom-order";
import { CatalogSyncDocument } from "@/models/catalog-sync";
import { ComparisonEvaluation } from "./comparator";

export function compareCustomOrderState(
  customOrder: Pick<
    CustomOrderDocument,
    "customOrderNumber" | "status" | "validationCertainty" | "erpSyncStatus" | "degradedModeCaptured"
  >,
  supportsCustomOrders: boolean
): ComparisonEvaluation {
  const localSnapshot = {
    customOrderNumber: customOrder.customOrderNumber,
    status: customOrder.status,
    validationCertainty: customOrder.validationCertainty,
    erpSyncStatus: customOrder.erpSyncStatus,
    degradedModeCaptured: customOrder.degradedModeCaptured,
  };

  if (!supportsCustomOrders && customOrder.erpSyncStatus === "DEGRADED_PENDING") {
    return {
      hasDiscrepancy: true,
      discrepancyType: "PROVIDER_CAPABILITY_UNSUPPORTED",
      severity: "LOW",
      differenceSummary: `Custom order ${customOrder.customOrderNumber} is awaiting ERP validation, but active provider does not support custom-order submission.`,
      suggestedAction: "Review locally or revalidate reference SKU once ERP is reachable.",
      autoResolvable: false,
      requiresManualReview: true,
      evidenceSource: "ERP Provider Capability Inspection",
      localSnapshot,
      erpSnapshot: { supportsCustomOrders: false },
    };
  }

  return {
    hasDiscrepancy: false,
    differenceSummary: "Custom order state is consistent.",
    suggestedAction: "No action required.",
    autoResolvable: false,
    requiresManualReview: false,
    evidenceSource: "CustomOrder",
    localSnapshot,
    erpSnapshot: null,
  };
}

export function compareProductSyncState(
  latestSync: Pick<CatalogSyncDocument, "syncId" | "status" | "completedAt" | "errorMessage"> | null,
  localCount: number,
  now = new Date()
): ComparisonEvaluation {
  const localSnapshot = {
    localProductCount: localCount,
    lastSyncId: latestSync?.syncId ?? null,
    lastSyncStatus: latestSync?.status ?? "NONE",
    lastCompletedAt: latestSync?.completedAt ? new Date(latestSync.completedAt).toISOString() : null,
  };

  const isStale =
    !latestSync ||
    latestSync.status === "FAILED" ||
    (latestSync.completedAt &&
      now.getTime() - new Date(latestSync.completedAt).getTime() > 24 * 60 * 60 * 1000);

  if (isStale) {
    return {
      hasDiscrepancy: true,
      discrepancyType: "PRODUCT_SYNC_STALE",
      severity: latestSync?.status === "FAILED" ? "MEDIUM" : "LOW",
      differenceSummary:
        latestSync?.status === "FAILED"
          ? `Latest catalog sync failed: ${latestSync.errorMessage || "unknown error"}.`
          : "Catalog synchronization has not completed within the last 24 hours.",
      suggestedAction: "Trigger a catalog sync from /products to refresh ERP master data.",
      autoResolvable: false,
      requiresManualReview: true,
      evidenceSource: "CatalogSync Metadata",
      localSnapshot,
      erpSnapshot: null,
    };
  }

  return {
    hasDiscrepancy: false,
    differenceSummary: "Catalog synchronization metadata is up to date.",
    suggestedAction: "No action required.",
    autoResolvable: false,
    requiresManualReview: false,
    evidenceSource: "CatalogSync",
    localSnapshot,
    erpSnapshot: null,
  };
}
