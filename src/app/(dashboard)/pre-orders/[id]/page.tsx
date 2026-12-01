import { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/context";
import { PreOrderDetailView } from "@/features/pre-orders/components/pre-order-detail-view";

export const metadata: Metadata = {
  title: "Pre-Order Details — FieldSales Pro",
  description: "Inspect pre-order items, status history, and management actions.",
};

export default async function PreOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const auth = await getAuthContext();
  if (!auth) {
    redirect("/login");
  }

  const { id } = await params;
  return <PreOrderDetailView preOrderId={id} userRole={auth.role} />;
}
