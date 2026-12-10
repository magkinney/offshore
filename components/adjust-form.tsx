import Form from "next/form";
import { SubmitButton } from "@/components/pending";
import type { Overrides } from "@/lib/validation";
import { BOARD_TYPES, type SurferProfile } from "@/types";

/**
 * Temporary adjustments via a GET form: the URL holds the state, nothing is saved.
 * next/form navigates on the client, so the advisor conversation stays on screen.
 */
export function AdjustForm({ profile, overrides }: { profile: SurferProfile; overrides: Overrides }) {
  return (
    <details className="card p-4">
      <summary className="cursor-pointer text-sm font-medium">Adjust for this session (not saved)</summary>
      <Form action="/dashboard" scroll={false} className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {overrides.date && <input type="hidden" name="date" value={overrides.date} />}
        {overrides.wave_preference && <input type="hidden" name="wave_preference" value={overrides.wave_preference} />}
        <label>
          <span className="label">Min ft</span>
          <input name="min_wave_height" type="number" min={0} max={30} step={0.5} defaultValue={profile.preferred_min_wave_height} className="field" />
        </label>
        <label>
          <span className="label">Max ft</span>
          <input name="max_wave_height" type="number" min={0} max={30} step={0.5} defaultValue={profile.preferred_max_wave_height} className="field" />
        </label>
        <label>
          <span className="label">Board</span>
          <select name="board_type" defaultValue={profile.board_type} className="field">
            {BOARD_TYPES.map((b) => <option key={b}>{b}</option>)}
          </select>
        </label>
        <label>
          <span className="label">Radius mi</span>
          <input name="search_radius_miles" type="number" min={5} max={150} defaultValue={profile.search_radius_miles} className="field" />
        </label>
        <SubmitButton className="btn col-span-2 sm:col-span-4" pendingText="Updating…">
          Update ranking
        </SubmitButton>
      </Form>
    </details>
  );
}
