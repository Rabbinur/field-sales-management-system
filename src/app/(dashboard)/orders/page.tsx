import { Metadata } from "next";
import { OrderListView } from "@/features/orders/components/order-list-view";

export const metadata: Metadata = {
  title: "Regular Orders — FieldSales Pro",
  description: "Regular order management, ERP price verification, and submission tracking.",
};

export default function OrdersPage() {
  return <OrderListView />;
}
