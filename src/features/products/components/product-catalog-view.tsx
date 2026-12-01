"use client";

import React, { useState } from "react";
import { CheckCircle2, AlertCircle } from "lucide-react";
import {
  useGetProductsQuery,
  useGetCatalogSyncStatusQuery,
  useTriggerCatalogSyncMutation,
} from "@/features/products/api/products-api";
import { CatalogProductDTO } from "@/types/catalog/product";
import { ProductCatalogHeader } from "./product-catalog-header";
import { CatalogSyncBanner } from "./catalog-sync-banner";
import { ProductFiltersBar } from "./product-filters-bar";
import { ProductGrid } from "./product-grid";
import { ProductDetailDrawer } from "./product-detail-drawer";

export function ProductCatalogView() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [status, setStatus] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [selectedProduct, setSelectedProduct] = useState<CatalogProductDTO | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const {
    data: productsData,
    isLoading: isProductsLoading,
    isFetching: isProductsFetching,
  } = useGetProductsQuery({
    page,
    limit: 12,
    search: search.trim() || undefined,
    category: selectedCategory !== "ALL" ? selectedCategory : undefined,
    status,
  });

  const { data: syncStatusData } = useGetCatalogSyncStatusQuery();
  const [triggerSync, { isLoading: isSyncing }] = useTriggerCatalogSyncMutation();

  const handleSync = async () => {
    try {
      setFeedback(null);
      const res = await triggerSync().unwrap();
      setFeedback({
        type: "success",
        message: res.message || "Catalog synchronized successfully from authoritative ERP.",
      });
      setTimeout(() => setFeedback(null), 5000);
    } catch (err: unknown) {
      const msg = err && typeof err === "object" && "data" in err
        ? ((err as { data?: { error?: string } }).data?.error || "Sync failed.")
        : "Failed to trigger catalog synchronization.";
      setFeedback({ type: "error", message: msg });
      setTimeout(() => setFeedback(null), 6000);
    }
  };

  const handleResetFilters = () => {
    setSearch("");
    setSelectedCategory("ALL");
    setStatus("ALL");
    setPage(1);
  };

  const products = productsData?.data || [];
  const pagination = productsData?.pagination;
  const categories = productsData?.categories || [];
  const syncStatus = syncStatusData?.data || productsData?.syncStatus;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <ProductCatalogHeader
        syncStatus={syncStatus}
        isSyncing={isSyncing}
        onSync={handleSync}
      />

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border flex items-center gap-2.5 text-sm transition-all animate-in fade-in ${
            feedback.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400"
              : "bg-destructive/10 border-destructive/20 text-destructive"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      <CatalogSyncBanner syncStatus={syncStatus} />

      <ProductFiltersBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        selectedCategory={selectedCategory}
        onCategorySelect={(cat) => {
          setSelectedCategory(cat);
          setPage(1);
        }}
        categories={categories}
        status={status}
        onStatusChange={(newStatus) => {
          setStatus(newStatus);
          setPage(1);
        }}
      />

      <ProductGrid
        products={products}
        pagination={pagination}
        isLoading={isProductsLoading || isProductsFetching}
        onPageChange={setPage}
        onSelectProduct={setSelectedProduct}
        onResetFilters={handleResetFilters}
      />

      <ProductDetailDrawer
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
      />
    </div>
  );
}
