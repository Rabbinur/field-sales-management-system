import { Metadata } from "next";
import { FieldOperationsView } from "@/features/field-operations/components/field-operations-view";

export const metadata: Metadata = {
  title: "Outlets Directory | Field Sales Management System",
  description: "Dealership-scoped customer retail stores and outlet accounts.",
};

export default function OutletsPage() {
  return <FieldOperationsView />;
}
