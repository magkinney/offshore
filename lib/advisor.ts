/**
 * AI surf advisor. The model never ranks spots: it reads data we retrieved and,
 * when the user wants different conditions, calls one tool. We validate those
 * arguments and re-run the deterministic engine.
 */
import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { mergeOverrides } from "@/lib/overrides";
import { getRecommendations } from "@/lib/recommendation-service";
import { SPOT_METADATA } from "@/lib/spot-metadata";
import { overridesSchema, type Overrides } from "@/lib/validation";
import { BOARD_TYPES, WAVE_PREFERENCES, type SurferProfile } from "@/types";
import { timed } from "@/lib/timing";

export const DEFAULT_MODEL = "claude-haiku-5-5";
const MAX_TOKENS = 4000;
const MAX_MODEL_CALLS = 3;

const SYSTEM = `You are OFFSHORE's surf advisor. Be brief (under 120 words), warm and plain-spoken. Plain text only, no markdown.

Rules:
- Use only the data in <surf_data> and tool results. Never invent forecasts, tides, hourly windows, crowds, hazards or spot characteristics. If something is not in the data, say you don't have it.
- Compatibility (OFFSHORE, personalised) and forecast quality (OpenSwells) are different scores. Do not mix them up.
- unverified_spot_notes are informal and unchecked. Say so when you rely on them ("our unverified notes suggest..."). Never present them as safety guidance.
- Null notes mean suitability is unknown. Unknown is not evidence that a spot is safe or suitable.
- daily_summaries describe a whole day; current_conditions describe the time in retrieved_at. Do not mix them. If out_of_date is true, say the data is old.
- Wind and swell exist only for current conditions, never for future days.
- When the user wants different conditions (day, wave size, board, wave character, travel distance), call set_temporary_preferences first, then answer from its result. Pass only what should change.
- Changes are temporary. You cannot edit the saved profile; point to the Profile page for that. You cannot change skill level.
- If matches are poor, say so honestly. Never describe a score as a safety guarantee.
- Wave sizes in feet: ankle 0-1, knee 1-2, waist 2-3, chest 3-4.5, head 4.5-6, overhead 6-9.`;

const TOOL: Anthropic.Tool = {
  name: "set_temporary_preferences",
  description:
    "Re-rank spots with temporary preference changes. Updates the user's dashboard; does not change their saved profile.",
  input_schema: {
    type: "object",
    properties: {
      date: { type: "string", description: "YYYY-MM-DD, chosen from available_dates" },
      min_wave_height: { type: "number", description: "feet" },
      max_wave_height: { type: "number", description: "feet" },
      board_type: { type: "string", enum: [...BOARD_TYPES] },
      wave_preference: { type: "string", enum: [...WAVE_PREFERENCES] },
      search_radius_miles: { type: "integer", description: "5-150" },
    },
    additionalProperties: false,
  },
};

type Result = Awaited<ReturnType<typeof getRecommendations>>;

export function summarize(r: Result) {
  return {
    today: r.today,
    showing_date: r.date,
    available_dates: r.dates,
    spots_not_loaded: r.gaps,
    preferences_in_use: {
      location: r.profile.location,
      skill_level: r.profile.skill_level,
      board_type: r.profile.board_type,
      wave_height_ft: [r.profile.preferred_min_wave_height, r.profile.preferred_max_wave_height],
      wave_preference: r.profile.wave_preference,
      search_radius_miles: r.profile.search_radius_miles,
    },
    spots: r.recommendations.map((rec) => ({
      name: rec.spot.name,
      miles_straight_line: Math.round(rec.spot.distanceMiles),
      offshore_compatibility_0_to_100: rec.compatibility,
      match: rec.match,
      reasons: rec.reasons.map((x) => x.text),
      scored_from: rec.basis === "current" ? "current_conditions" : "daily_summary",
      retrieved_at: rec.retrievedAt,
      out_of_date: rec.stale,
      current_conditions: rec.current && {
        surf_range: rec.current.surf,
        surf_high_ft: rec.current.surfHiFt,
        openswells_quality_0_to_100: rec.current.score,
        swell_height_ft: rec.current.swellFt,
        swell_period_seconds: rec.current.swellPeriodS,
        swell_from_direction: rec.current.swellDir,
        wind_speed_mph: rec.current.windMph,
        wind_from_direction: rec.current.windDir,
      },
      daily_summaries: r.forecasts.get(rec.spot.id)?.days.map((d) => ({
        date: d.date,
        surf_range: d.surf,
        wave_height_ft: d.heightFt,
        openswells_quality_0_to_100: d.score,
        condition: d.condition,
      })),
      unverified_spot_notes: spotNotes(rec.spot.id),
    })),
  };
}

function spotNotes(id: string) {
  const meta = SPOT_METADATA[id];
  if (!meta) return null;
  return {
    verified: false,
    break_type: meta.breakType,
    suggested_minimum_skill: meta.minSkill,
    suggested_boards: meta.boards,
    suggested_character: meta.character,
  };
}

export class AdvisorError extends Error {}

export async function askAdvisor(args: {
  profile: SurferProfile;
  overrides: Overrides;
  message: string;
  history: { role: "user" | "assistant"; text: string }[];
  client?: Pick<Anthropic, "messages">;
  recommend?: typeof getRecommendations;
}): Promise<{ reply: string; overrides: Overrides }> {
  const rank = args.recommend ?? getRecommendations;
  const recommend: typeof getRecommendations = (profile, o) => timed("advisor.ranking", () => rank(profile, o));
  const client = args.client ?? new Anthropic({ timeout: 25_000, maxRetries: 1 });
  let overrides = args.overrides;
  const data = summarize(await recommend(args.profile, overrides));

  const messages: Anthropic.MessageParam[] = [
    ...args.history.map((h) => ({ role: h.role, content: h.text })),
    {
      role: "user",
      content: `<surf_data>${JSON.stringify(data)}</surf_data>\n\n${args.message}`,
    },
  ];

  for (let call = 0; call < MAX_MODEL_CALLS; call++) {
    const response = await timed(
      "advisor.model",
      () =>
        client.messages.create({
          model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
          max_tokens: MAX_TOKENS,
          system: SYSTEM,
          tools: [TOOL],
          messages,
        }),
      () => ({ call: call + 1 }),
    );
    if (response.stop_reason === "refusal") throw new AdvisorError("The advisor declined that request.");

    const toolUses = response.content.filter((b) => b.type === "tool_use");
    if (response.stop_reason !== "tool_use" || toolUses.length === 0) {
      const reply = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
      if (!reply) throw new AdvisorError("The advisor did not return an answer. Try rephrasing.");
      return { reply, overrides };
    }

    // Keep the full content (including thinking blocks) when continuing the turn.
    messages.push({ role: "assistant", content: response.content });
    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const use of toolUses) {
      const parsed = overridesSchema.safeParse(use.input);
      const inverted =
        parsed.success &&
        (parsed.data.min_wave_height ?? 0) > (parsed.data.max_wave_height ?? Infinity);
      if (use.name !== TOOL.name || !parsed.success || inverted) {
        results.push({ type: "tool_result", tool_use_id: use.id, is_error: true, content: "Invalid arguments. Nothing changed." });
        continue;
      }
      overrides = mergeOverrides(overrides, parsed.data);
      const updated = await recommend(args.profile, overrides);
      // An unavailable date falls back; keep the stored override truthful.
      if (overrides.date && overrides.date !== updated.date) overrides = { ...overrides, date: updated.date };
      results.push({ type: "tool_result", tool_use_id: use.id, content: JSON.stringify(summarize(updated)) });
    }
    messages.push({ role: "user", content: results });
  }
  throw new AdvisorError("The advisor could not finish. Try a simpler question.");
}
