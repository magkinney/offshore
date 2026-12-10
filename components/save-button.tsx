"use client";

import { unstable_rethrow } from "next/navigation";
import { useOptimistic, useRef, useState, useTransition } from "react";
import { toggleSavedSpot } from "@/app/actions";

export function SaveButton({ spotId, saved }: { spotId: string; saved: boolean }) {
  const [pending, start] = useTransition();
  // Shows the new value at once; falls back to the server's value if the save fails.
  const [shown, setShown] = useOptimistic(saved);
  const [error, setError] = useState<string>();
  // `disabled` only applies after a re-render, so a ref guards against double clicks.
  const inFlight = useRef(false);

  function toggle() {
    if (inFlight.current) return;
    inFlight.current = true;
    const next = !shown;
    setError(undefined);
    start(async () => {
      setShown(next);
      try {
        setError((await toggleSavedSpot(spotId, next)).error);
      } catch (e) {
        unstable_rethrow(e); // an expired session redirects to /login
        setError("Could not update saved spots.");
      } finally {
        inFlight.current = false;
      }
    });
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" className="btn-quiet" aria-pressed={shown} disabled={pending} onClick={toggle}>
        {shown ? "★ Saved" : "☆ Save"}
      </button>
      {error && <span role="alert" className="text-xs text-rust">{error}</span>}
    </span>
  );
}
