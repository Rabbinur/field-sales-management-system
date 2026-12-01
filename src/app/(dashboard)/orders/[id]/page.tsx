import { Metadata } from "next";
import { OrderDetailView } from "@/features/orders/components/order-detail-view";

export const metadata: Metadata = {
  title: "Order Details — FieldSales Pro",
  description: "Inspect regular order line items, ERP status, and submission timeline.",
};

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <OrderDetailView orderId={id} />;
}
