import { Metadata } from "next";
import { CustomOrderListView } from "@/features/custom-orders/components/custom-order-list-view";

export const metadata: Metadata = {
  title: "Custom Orders — FieldSales Pro",
  description: "Custom commercial requests and degraded-mode local order capture.",
};

export default function CustomOrdersPage() {
  return <CustomOrderListView />;
}
