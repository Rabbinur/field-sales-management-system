import { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/context";
import { OrderCreateView } from "@/features/orders/components/order-create-view";

export const metadata: Metadata = {
  title: "New Regular Order — FieldSales Pro",
  description: "Create and submit a regular sales order to Mother Company ERP.",
};

export default async function NewOrderPage() {
  const auth = await getAuthContext();
  if (!auth) {
    redirect("/login");
  }

  const businessId = auth.membership.businessId || "DEFAULT";
  const source = auth.role === "SALES_REPRESENTATIVE" ? "SR_MOBILE" : "WEB_PORTAL";

  return <OrderCreateView businessId={businessId} source={source} />;
}
