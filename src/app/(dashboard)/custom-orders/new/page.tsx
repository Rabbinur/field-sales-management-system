import { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/context";
import { CustomOrderCreateView } from "@/features/custom-orders/components/custom-order-create-view";

export const metadata: Metadata = {
  title: "New Custom Order — FieldSales Pro",
  description: "Create a custom order request with degraded-mode local fallback.",
};

export default async function NewCustomOrderPage() {
  const auth = await getAuthContext();
  if (!auth) {
    redirect("/login");
  }

  const businessId = auth.membership.businessId || "DEFAULT";
  const source = auth.role === "SALES_REPRESENTATIVE" ? "SR_MOBILE" : "WEB_PORTAL";

  return <CustomOrderCreateView businessId={businessId} source={source} />;
}
