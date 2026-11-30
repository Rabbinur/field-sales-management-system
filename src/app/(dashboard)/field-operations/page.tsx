import { Metadata } from "next";
import { FieldOperationsView } from "@/features/field-operations/components/field-operations-view";

export const metadata: Metadata = {
  title: "Field Operations & Dispatch | Field Sales Management System",
  description:
    "Dealership-scoped outlet retail network, recurring field beat assignments, sequencing routes, and visit monitoring.",
};

export default function FieldOperationsPage() {
  return <FieldOperationsView />;
}
