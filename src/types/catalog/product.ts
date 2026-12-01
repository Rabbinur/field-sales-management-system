export interface CatalogProductDTO {
  id: string;
  businessId: string;
  erpProductId: string;
  sku: string;
  name: string;
  description?: string;
  category: string;
  unit: string;
  basePrice: number;
  currency: string;
  isActive: boolean;
  isMock: boolean;
  sourceProvider: string;
  lastSyncedAt: string;
  erpUpdatedAt?: string;
  createdAt: string;
  updatedAt: string;
  stock?: {
    available: number;
    reserved: number;
    inStock: boolean;
  };
}

export interface CatalogCategoryDTO {
  name: string;
  count: number;
}

export interface CatalogSyncStatusDTO {
  businessId: string;
  lastSyncAt: string | null;
  status: "IDLE" | "IN_PROGRESS" | "COMPLETED" | "FAILED" | "PARTIAL";
  providerType: string;
  productsFetched: number;
  productsUpserted: number;
  errorsCount: number;
  lastError?: string | null;
  isMock: boolean;
  totalProductsInCatalog: number;
  totalCategoriesCount: number;
}

export interface CatalogPaginationDTO {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface CatalogListResponseDTO {
  success: boolean;
  data: CatalogProductDTO[];
  pagination: CatalogPaginationDTO;
  categories: CatalogCategoryDTO[];
  syncStatus?: CatalogSyncStatusDTO;
}
