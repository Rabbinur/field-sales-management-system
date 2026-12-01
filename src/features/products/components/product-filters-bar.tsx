"use client";

import React from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { CatalogCategoryDTO } from "@/types/catalog/product";

interface ProductFiltersBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  selectedCategory: string;
  onCategorySelect: (category: string) => void;
  categories: CatalogCategoryDTO[];
  status: "ALL" | "ACTIVE" | "INACTIVE";
  onStatusChange: (status: "ALL" | "ACTIVE" | "INACTIVE") => void;
}

export function ProductFiltersBar({
  search,
  onSearchChange,
  selectedCategory,
  onCategorySelect,
  categories,
  status,
  onStatusChange,
}: ProductFiltersBarProps) {
  const totalCount = categories.reduce((sum, c) => sum + c.count, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by name, SKU, or description..."
            className="pl-9 pr-8 h-10 w-full bg-background"
          />
          {search && (
            <button
              onClick={() => onSearchChange("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 rounded-full"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 p-1 bg-muted/60 rounded-xl border border-border/40 shrink-0 self-start sm:self-auto">
          {(["ALL", "ACTIVE", "INACTIVE"] as const).map((s) => (
            <button
              key={s}
              onClick={() => onStatusChange(s)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${
                status === s
                  ? "bg-background text-foreground shadow-xs font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {s === "ALL" ? "All Status" : s === "ACTIVE" ? "Active" : "Inactive"}
            </button>
          ))}
        </div>
      </div>

      {categories.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          <button
            onClick={() => onCategorySelect("ALL")}
            className={`px-3 py-1.5 text-xs font-medium rounded-full border transition-all whitespace-nowrap shrink-0 ${
              selectedCategory === "ALL"
                ? "bg-primary text-primary-foreground border-primary font-semibold shadow-xs"
                : "bg-card text-muted-foreground border-border/80 hover:border-primary/40 hover:text-foreground"
            }`}
          >
            All Categories {totalCount > 0 ? `(${totalCount})` : ""}
          </button>

          {categories.map((cat) => (
            <button
              key={cat.name}
              onClick={() => onCategorySelect(cat.name)}
              className={`px-3 py-1.5 text-xs font-medium rounded-full border transition-all whitespace-nowrap shrink-0 ${
                selectedCategory === cat.name
                  ? "bg-primary text-primary-foreground border-primary font-semibold shadow-xs"
                  : "bg-card text-muted-foreground border-border/80 hover:border-primary/40 hover:text-foreground"
              }`}
            >
              {cat.name} ({cat.count})
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
