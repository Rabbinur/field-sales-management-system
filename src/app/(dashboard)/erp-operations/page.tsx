import { Metadata } from "next";
import { MotherERPOperationsView } from "@/features/erp-integration/components/mother-erp-operations-view";

export const metadata: Metadata = {
  title: "Mother ERP Operations — FieldSales Pro",
  description: "Live Mother ERP customer management, order lifecycle, and cash collection workflows.",
};

export default function MotherERPOperationsPage() {
  return <MotherERPOperationsView />;
}
