import { ComparePage } from "@/components/compare/compare-page";

export default async function CompareRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const raw = Array.isArray(params.targets) ? params.targets[0] : params.targets;
  return <ComparePage initialRaw={raw ?? ""} />;
}
