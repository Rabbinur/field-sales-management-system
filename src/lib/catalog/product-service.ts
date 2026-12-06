import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Product, ProductDocument } from "@/models/product";
import { ERPService, ServiceAuthContext } from "@/lib/erp/erp-service";
import {
  CatalogProductDTO,
  CatalogCategoryDTO,
  CatalogListResponseDTO,
  CatalogPaginationDTO,
} from "@/types/catalog/product";
import { CatalogProductQueryInput } from "@/types/catalog/schemas";
import { CatalogSyncService } from "./sync-service";
import { tenantCache } from "@/lib/cache/tenant-cache";

export interface ProductQueryOptions {
  checkStock?: boolean;
  dealershipId?: string;
  userId?: string;
  role?: string;
}

export class ProductService {
  /**
   * Lists catalog products for a tenant with filtering, search, and pagination
   */
  public static async listProducts(
    businessId: string,
    query: CatalogProductQueryInput,
    options?: ProductQueryOptions
  ): Promise<CatalogListResponseDTO> {
    await connectDB();

    // Check if catalog is initialized (cached per tenant for 60s to avoid countDocuments on every page load)
    const isInitialized = tenantCache.get<boolean>("catalog:initialized", businessId, "ready");
    if (!isInitialized) {
      const existingCount = await Product.countDocuments({ businessId });
      if (existingCount === 0) {
        try {
          await CatalogSyncService.syncProducts({
            businessId,
            dealershipId: options?.dealershipId,
            triggeredBy: options?.userId || "AUTO_INIT",
          });
          tenantCache.set("catalog:initialized", businessId, "ready", true, 60_000);
        } catch (err) {
          // Log auto-init sync error but do not fail the read query
          console.warn(`[ProductService] Auto-init sync failed for ${businessId}:`, err);
        }
      } else {
        tenantCache.set("catalog:initialized", businessId, "ready", true, 60_000);
      }
    }

    // Build filter using safe $and composition
    const andClauses: Record<string, unknown>[] = [{ businessId }];

    if (options?.dealershipId && options.dealershipId !== "ALL") {
      const scopedCount = await Product.countDocuments({
        businessId,
        dealershipId: options.dealershipId,
      });
      if (scopedCount > 0) {
        andClauses.push({ dealershipId: options.dealershipId });
      } else {
        andClauses.push({
          $or: [
            { dealershipId: options.dealershipId },
            { dealershipId: { $exists: false } },
            { dealershipId: null },
          ],
        });
      }
    }

    if (query.category && query.category.toUpperCase() !== "ALL") {
      andClauses.push({ category: query.category });
    }

    if (query.status === "ACTIVE") {
      andClauses.push({ isActive: true });
    } else if (query.status === "INACTIVE") {
      andClauses.push({ isActive: false });
    }

    if (query.search && query.search.trim().length > 0) {
      const sanitized = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const searchRegex = new RegExp(sanitized, "i");
      andClauses.push({
        $or: [{ name: searchRegex }, { sku: searchRegex }, { description: searchRegex }],
      });
    }

    const filter = andClauses.length === 1 ? andClauses[0] : { $and: andClauses };

    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const [total, docs, categories, syncStatus] = await Promise.all([
      Product.countDocuments(filter),
      Product.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
      this.listCategories(businessId),
      CatalogSyncService.getSyncStatus(businessId),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;
    const pagination: CatalogPaginationDTO = { page, limit, total, totalPages };

    const items: CatalogProductDTO[] = (docs as ProductDocument[]).map((doc) =>
      this.toDTO(doc)
    );

    return {
      success: true,
      data: items,
      pagination,
      categories,
      syncStatus,
    };
  }

  /**
   * Retrieves single product by MongoDB ID, ERP Product ID, or SKU
   */
  public static async getProductByIdOrSku(
    businessId: string,
    idOrSku: string,
    options?: ProductQueryOptions
  ): Promise<CatalogProductDTO | null> {
    await connectDB();

    const identifier = idOrSku.trim();
    const orClauses: Record<string, unknown>[] = [
      { erpProductId: identifier },
      { sku: identifier.toUpperCase() },
    ];

    if (mongoose.Types.ObjectId.isValid(identifier)) {
      orClauses.push({ _id: identifier });
    }

    const doc = (await Product.findOne({
      businessId,
      $or: orClauses,
    }).lean()) as ProductDocument | null;

    if (!doc) return null;

    let stockInfo: CatalogProductDTO["stock"] | undefined = undefined;

    if (options?.checkStock) {
      try {
        const authCtx: ServiceAuthContext = {
          businessId,
          dealershipId: options.dealershipId,
          userId: options.userId || "SYSTEM",
          role: options.role || "SYSTEM",
        };
        const stockResult = await ERPService.getStock(authCtx, { sku: doc.sku });
        stockInfo = {
          available: stockResult.availableQuantity,
          reserved: stockResult.reservedQuantity,
          inStock: stockResult.inStock,
        };
      } catch (err) {
        console.warn(`[ProductService] Stock check failed for SKU ${doc.sku}:`, err);
      }
    }

    return this.toDTO(doc, stockInfo);
  }

  /**
   * Retrieves category list with counts for tenant
   */
  public static async listCategories(businessId: string): Promise<CatalogCategoryDTO[]> {
    return tenantCache.getOrSet("catalog:categories", businessId, "all", 30_000, async () => {
      await connectDB();

      const results = await Product.aggregate<{ _id: string; count: number }>([
        { $match: { businessId } },
        { $group: { _id: "$category", count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]);

      return results
        .filter((r) => Boolean(r._id))
        .map((r) => ({
          name: r._id,
          count: r.count,
        }));
    });
  }

  private static toDTO(
    doc: ProductDocument,
    stock?: CatalogProductDTO["stock"]
  ): CatalogProductDTO {
    return {
      id: doc._id.toString(),
      businessId: doc.businessId,
      erpProductId: doc.erpProductId,
      sku: doc.sku,
      name: doc.name,
      description: doc.description || "",
      category: doc.category,
      unit: doc.unit,
      basePrice: doc.basePrice,
      currency: doc.currency || "BDT",
      isActive: Boolean(doc.isActive),
      isMock: Boolean(doc.isMock),
      sourceProvider: doc.sourceProvider,
      lastSyncedAt: doc.lastSyncedAt
        ? new Date(doc.lastSyncedAt).toISOString()
        : new Date().toISOString(),
      erpUpdatedAt: doc.erpUpdatedAt ? new Date(doc.erpUpdatedAt).toISOString() : undefined,
      createdAt: doc.createdAt
        ? new Date(doc.createdAt).toISOString()
        : new Date().toISOString(),
      updatedAt: doc.updatedAt
        ? new Date(doc.updatedAt).toISOString()
        : new Date().toISOString(),
      stock,
    };
  }
}
