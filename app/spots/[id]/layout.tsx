import { notFound } from "next/navigation";
import { fetchDirectory } from "@/lib/openswells";
import { spotIdSchema } from "@/lib/validation";

/**
 * Checks the spot exists above the loading skeleton. Once loading.tsx starts
 * streaming, the status is already 200, so this is what keeps unknown spots a
 * real 404. Reads only the public directory (cached); the page checks the user.
 */
export default async function SpotLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const id = spotIdSchema.safeParse((await params).id);
  if (!id.success || !(await fetchDirectory()).some((s) => s.id === id.data)) notFound();
  return children;
}
