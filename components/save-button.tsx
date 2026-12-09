"use client";

import { useState, useTransition } from "react";
import { toggleSavedSpot } from "@/app/actions";

export function SaveButton({ spotId, saved }: { spotId: string; saved: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        className="btn-quiet"
        aria-pressed={saved}
        disabled={pending}
        onClick={() => start(async () => setError((await toggleSavedSpot(spotId, !saved)).error))}
      >
        {saved ? "★ Saved" : "☆ Save"}
      </button>
      {error && <span role="alert" className="text-xs text-rust">{error}</span>}
    </span>
  );
}
