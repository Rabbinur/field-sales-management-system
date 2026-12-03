import { TargetDetailView } from "@/features/targets/components/target-detail-view";

export default async function TargetDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <TargetDetailView targetId={id} />;
}
