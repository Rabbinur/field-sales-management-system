import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { Product } from "@/models/product";
import { CatalogSync, CatalogSyncDocument } from "@/models/catalog-sync";
import { ERPService } from "@/lib/erp/erp-service";
import { ERPIntegrationError } from "@/types/erp/errors";
import { ERPRequestContext } from "@/types/erp/contracts";
import { CatalogSyncStatusDTO } from "@/types/catalog/product";
import { tenantCache } from "@/lib/cache/tenant-cache";

export interface SyncCatalogParams {
  businessId: string;
  triggeredBy?: string;
  dealershipId?: string;
}

export class CatalogSyncService {
  /**
   * Synchronizes product catalog from the authoritative ERP provider into local read-model
   */
  public static async syncProducts(params: SyncCatalogParams): Promise<CatalogSyncDocument> {
    await connectDB();
    const startTime = Date.now();
    const syncId = `SYNC-${crypto.randomUUID()}`;

    // 1. Concurrency Check: avoid overlapping sync jobs for the same tenant
    const staleThreshold = new Date(Date.now() - 5 * 60 * 1000); // 5 min lock timeout
    const activeSync = await CatalogSync.findOne({
      businessId: params.businessId,
      status: "IN_PROGRESS",
      startedAt: { $gte: staleThreshold },
    });

    if (activeSync) {
      throw new ERPIntegrationError({
        message: "Catalog synchronization is already in progress for this organization.",
        category: "CONFLICT",
        statusCode: 409,
        isTransient: false,
      });
    }

    // 2. Create in-progress sync record
    const syncDoc = await CatalogSync.create({
      businessId: params.businessId,
      syncId,
      status: "IN_PROGRESS",
      providerType: "MOTHER_ERP",
      productsFetched: 0,
      productsUpserted: 0,
      errorsCount: 0,
      startedAt: new Date(),
      triggeredBy: params.triggeredBy || "SYSTEM",
    });

    let totalFetched = 0;
    let totalUpserted = 0;

    try {
      const provider = await ERPService.getProvider(params.businessId, params.dealershipId);
      syncDoc.providerType = provider.providerType;

      const ctx: ERPRequestContext = {
        businessId: params.businessId,
        dealershipId: params.dealershipId,
        correlationId: `sync-${syncId}`,
      };

      let cursor: string | undefined = undefined;
      let hasMore = true;

      // 3. Paginate through ERP products in bounded batches
      while (hasMore) {
        const page = await provider.listProducts(ctx, { cursor, limit: 50 });
        const items = page.items || [];
        totalFetched += items.length;

        if (items.length > 0) {
          const bulkOps = items.map((prod) => ({
            updateOne: {
              filter: {
                businessId: params.businessId,
                sku: prod.sku.toUpperCase(),
              },
              update: {
                $set: {
                  businessId: params.businessId,
                  ...(params.dealershipId ? { dealershipId: params.dealershipId } : {}),
                  erpProductId: prod.externalId,
                  sku: prod.sku.toUpperCase(),
                  name: prod.name,
                  description: prod.description || "",
                  category: prod.category,
                  unit: prod.unit,
                  basePrice: prod.basePrice,
                  currency: prod.currency || "BDT",
                  isActive: prod.isActive,
                  isMock: prod.isMock,
                  sourceProvider: provider.providerType,
                  lastSyncedAt: new Date(),
                  erpUpdatedAt: prod.updatedAt ? new Date(prod.updatedAt) : new Date(),
                },
              },
              upsert: true,
            },
          }));

          const bulkResult = await Product.bulkWrite(bulkOps);
          totalUpserted += (bulkResult.upsertedCount || 0) + (bulkResult.modifiedCount || 0) + (bulkResult.matchedCount || 0);
        }

        cursor = page.nextCursor || undefined;
        hasMore = Boolean(page.hasMore && cursor);
      }

      // 4. Record successful completion
      syncDoc.status = "COMPLETED";
      syncDoc.productsFetched = totalFetched;
      syncDoc.productsUpserted = totalUpserted;
      syncDoc.completedAt = new Date();
      syncDoc.durationMs = Date.now() - startTime;
      await syncDoc.save();

      tenantCache.invalidateTenant("catalog:categories", params.businessId);
      tenantCache.invalidateTenant("catalog:syncStatus", params.businessId);
      tenantCache.invalidateTenant("catalog:initialized", params.businessId);

      return syncDoc;
    } catch (err: unknown) {
      // 5. Safe failure handling: do NOT delete existing catalog on sync failure
      const errorMessage = err instanceof Error ? err.message : String(err);
      syncDoc.status = totalUpserted > 0 ? "PARTIAL" : "FAILED";
      syncDoc.productsFetched = totalFetched;
      syncDoc.productsUpserted = totalUpserted;
      syncDoc.errorsCount = syncDoc.errorsCount + 1;
      syncDoc.errorMessage = errorMessage.slice(0, 500);
      syncDoc.completedAt = new Date();
      syncDoc.durationMs = Date.now() - startTime;
      await syncDoc.save();

      throw err;
    }
  }

  /**
   * Retrieves latest sync status and metrics for tenant
   */
  public static async getSyncStatus(businessId: string): Promise<CatalogSyncStatusDTO> {
    return tenantCache.getOrSet("catalog:syncStatus", businessId, "latest", 30_000, async () => {
      await connectDB();

      const [latestSync, totalProducts, distinctCategories] = await Promise.all([
        CatalogSync.findOne({ businessId }).sort({ startedAt: -1 }).lean(),
        Product.countDocuments({ businessId }),
        Product.distinct("category", { businessId }),
      ]);

      const isMock = latestSync ? latestSync.providerType === "MOCK" : false;

      return {
        businessId,
        lastSyncAt: latestSync?.completedAt ? new Date(latestSync.completedAt).toISOString() : null,
        status: latestSync ? latestSync.status : "IDLE",
        providerType: latestSync?.providerType || "MOTHER_ERP",
        productsFetched: latestSync?.productsFetched || totalProducts,
        productsUpserted: latestSync?.productsUpserted || totalProducts,
        errorsCount: latestSync?.errorsCount || 0,
        lastError: latestSync?.errorMessage || null,
        isMock,
        totalProductsInCatalog: totalProducts,
        totalCategoriesCount: distinctCategories.length,
      };
    });
  }
}
