"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-md px-5 py-24 text-center">
      <h1 className="font-display text-3xl text-ocean">Caught inside.</h1>
      <p className="mt-3 text-sm">Something went wrong loading this page. Please try again.</p>
      <button onClick={reset} className="btn mt-6">Try again</button>
    </main>
  );
}
