import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return <PageSkeleton label="Reading this break…" width="max-w-3xl" blocks={["h-24", "h-40", "h-72"]} />;
}
