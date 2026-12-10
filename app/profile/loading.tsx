import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return <PageSkeleton label="Loading your profile…" width="max-w-2xl" blocks={["h-16", "h-80"]} />;
}
