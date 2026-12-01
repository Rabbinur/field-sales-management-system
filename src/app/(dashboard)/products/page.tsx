import { Metadata } from "next";
import { ProductCatalogView } from "@/features/products/components/product-catalog-view";

export const metadata: Metadata = {
  title: "Product Catalog — FieldSales Pro",
  description:
    "Authoritative ERP product catalog master, real-time inventory, categories and unit pricing.",
};

export default function ProductsPage() {
  return <ProductCatalogView />;
}
