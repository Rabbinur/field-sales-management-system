import { Metadata } from "next";
import { PreOrderListView } from "@/features/pre-orders/components/pre-order-list-view";

export const metadata: Metadata = {
  title: "Pre-Orders — FieldSales Pro",
  description: "Advance demand pre-order lifecycle management and tracking.",
};

export default function PreOrdersPage() {
  return <PreOrderListView />;
}
