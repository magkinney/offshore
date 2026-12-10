import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return <PageSkeleton label="Reading the ocean…" width="max-w-6xl" blocks={["h-48", "h-48", "h-48"]} />;
}
