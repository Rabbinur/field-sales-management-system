import { Metadata } from "next";
import { ERPIntegrationView } from "@/features/erp-integration/components/erp-integration-view";

export const metadata: Metadata = {
  title: "ERP Integration — FieldSales Pro",
  description: "Enterprise Resource Planning gateway integration, Mother ERP connection, circuit breaker and outbox management.",
};

export default function ERPIntegrationPage() {
  return <ERPIntegrationView />;
}
