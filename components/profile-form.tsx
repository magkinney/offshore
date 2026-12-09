"use client";

import { useActionState, useState } from "react";
import { saveProfile, type FormState } from "@/app/actions";
import { submitWithoutReset } from "@/components/submit-without-reset";
import { LOCATIONS } from "@/lib/locations";
import { WAVE_BANDS } from "@/lib/wave-height";
import { BOARD_TYPES, SKILL_LEVELS, WAVE_PREFERENCES, type SurferProfile } from "@/types";

const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace("-", " ");

export function ProfileForm({ profile }: { profile: SurferProfile | null }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveProfile, {});
  const [values, setValues] = useState({
    display_name: profile?.display_name ?? "",
    location: profile?.location ?? "Santa Monica",
    search_radius_miles: String(profile?.search_radius_miles ?? 30),
    skill_level: profile?.skill_level ?? "beginner",
    preferred_min_wave_height: String(profile?.preferred_min_wave_height ?? 1),
    preferred_max_wave_height: String(profile?.preferred_max_wave_height ?? 3),
    board_type: profile?.board_type ?? "longboard",
    wave_preference: profile?.wave_preference ?? "no-preference",
  });
  // Controlled inputs, so a server-side validation error does not reset the form.
  const bind = (name: keyof typeof values) => ({
    name,
    value: values[name],
    className: "field",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setValues((v) => ({ ...v, [name]: e.target.value })),
  });
  const options = (list: readonly string[]) => list.map((v) => <option key={v} value={v}>{title(v)}</option>);

  return (
    <form action={action} onSubmit={submitWithoutReset(action)} className="mt-8 grid gap-5 sm:grid-cols-2">
      <label className="sm:col-span-2">
        <span className="label">Display name</span>
        <input {...bind("display_name")} required maxLength={60} />
      </label>
      <label>
        <span className="label">Location</span>
        <select {...bind("location")}>{options(LOCATIONS.map((l) => l.name))}</select>
      </label>
      <label>
        <span className="label">Search radius (miles, straight line)</span>
        <input {...bind("search_radius_miles")} type="number" min={5} max={150} required />
      </label>
      <label>
        <span className="label">Skill level</span>
        <select {...bind("skill_level")}>{options(SKILL_LEVELS)}</select>
      </label>
      <label>
        <span className="label">Board</span>
        <select {...bind("board_type")}>{options(BOARD_TYPES)}</select>
      </label>
      <label>
        <span className="label">Smallest waves you want</span>
        <select {...bind("preferred_min_wave_height")}>
          {WAVE_BANDS.map((b) => <option key={b.key} value={b.min}>{b.label} (from {b.min} ft)</option>)}
        </select>
      </label>
      <label>
        <span className="label">Largest waves you want</span>
        <select {...bind("preferred_max_wave_height")}>
          {WAVE_BANDS.map((b) => <option key={b.key} value={b.max}>{b.label} (to {b.max} ft)</option>)}
        </select>
      </label>
      <label className="sm:col-span-2">
        <span className="label">Wave character</span>
        <select {...bind("wave_preference")}>{options(WAVE_PREFERENCES)}</select>
      </label>
      {state.error && <p role="alert" className="text-sm text-rust sm:col-span-2">{state.error}</p>}
      <button className="btn sm:col-span-2" disabled={pending}>
        {pending ? "Saving…" : "Save and see recommendations"}
      </button>
    </form>
  );
}
