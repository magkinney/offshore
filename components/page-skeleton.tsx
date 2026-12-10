import { Header } from "@/components/chrome";

/** Shown instantly while a signed-in page loads. Keeps the header so nothing jumps. */
export function PageSkeleton({ label, width, blocks }: { label: string; width: string; blocks: string[] }) {
  return (
    <>
      <Header signedIn />
      <main className={`mx-auto w-full ${width} px-5 py-8`} aria-busy="true">
        <p className="eyebrow">{label}</p>
        <div className="mt-6 space-y-4">
          {blocks.map((height, i) => <div key={i} className={`card animate-pulse ${height}`} />)}
        </div>
      </main>
    </>
  );
}
