import { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/context";
import { ReconciliationDashboardView } from "@/features/reconciliation/components/reconciliation-dashboard-view";

export const metadata: Metadata = {
  title: "Automatic Reconciliation — FieldSales Pro",
  description: "ERP reconciliation runs, discrepancy detection, and safe resolution dashboard.",
};

export default async function ReconciliationPage() {
  const auth = await getAuthContext();
  if (!auth) {
    redirect("/login");
  }

  return <ReconciliationDashboardView userRole={auth.role} />;
}
