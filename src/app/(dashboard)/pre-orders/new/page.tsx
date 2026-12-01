import { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/context";
import { PreOrderCreateView } from "@/features/pre-orders/components/pre-order-create-view";

export const metadata: Metadata = {
  title: "New Pre-Order — FieldSales Pro",
  description: "Create a draft or submitted pre-order for advance product demand.",
};

export default async function NewPreOrderPage() {
  const auth = await getAuthContext();
  if (!auth) {
    redirect("/login");
  }

  const businessId = auth.membership.businessId || "DEFAULT";
  const source = auth.role === "SALES_REPRESENTATIVE" ? "SR_MOBILE" : "WEB_PORTAL";

  return <PreOrderCreateView businessId={businessId} source={source} />;
}
