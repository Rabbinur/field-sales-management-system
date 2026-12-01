import { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/context";
import { CustomOrderDetailView } from "@/features/custom-orders/components/custom-order-detail-view";

export const metadata: Metadata = {
  title: "Custom Order Details — FieldSales Pro",
  description: "Inspect custom order specifications, validation certainty, and audit timeline.",
};

export default async function CustomOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const auth = await getAuthContext();
  if (!auth) {
    redirect("/login");
  }

  const { id } = await params;
  return <CustomOrderDetailView customOrderId={id} userRole={auth.role} />;
}
