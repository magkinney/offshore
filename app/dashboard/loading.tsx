export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-16" aria-busy="true">
      <p className="eyebrow">Reading the ocean…</p>
      <div className="mt-6 space-y-4">
        {[0, 1, 2].map((i) => <div key={i} className="card h-48 animate-pulse" />)}
      </div>
    </main>
  );
}
