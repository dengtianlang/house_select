import { PlateDetailPage } from "@/components/plate/plate-detail-page";

export default async function PlateRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PlateDetailPage plateId={id} />;
}
