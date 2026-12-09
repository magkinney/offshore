import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { askAdvisor } from "@/lib/advisor";
import type { SurferProfile } from "@/types";

const profile = { board_type: "longboard", location: "Malibu" } as SurferProfile;
const result = (date: string) =>
  ({ today: "2026-12-09", date, dates: ["2026-12-09", "2026-12-10"], profile, recommendations: [], forecasts: new Map(), gaps: { unavailable: 0, rateLimited: 0, failed: 0 } }) as never;

/** Scripted model: first asks for the tool with `input`, then answers. */
function model(input: unknown) {
  const create = vi
    .fn()
    .mockResolvedValueOnce({ stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "set_temporary_preferences", input }] })
    .mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "text", text: "Done." }] });
  return { create, client: { messages: { create } } as unknown as Anthropic };
}

const run = (m: ReturnType<typeof model>, recommend = vi.fn(async () => result("2026-12-10"))) =>
  askAdvisor({ profile, overrides: {}, message: "smaller tomorrow on my fish", history: [], client: m.client, recommend });

describe("advisor preference overrides", () => {
  it("applies valid arguments by re-running the engine", async () => {
    const recommend = vi.fn(async () => result("2026-12-10"));
    const input = { date: "2026-12-10", board_type: "fish", max_wave_height: 2 };
    const out = await run(model(input), recommend);
    expect(out).toEqual({ reply: "Done.", overrides: input });
    expect(recommend).toHaveBeenLastCalledWith(profile, input);
  });

  it("rejects invalid arguments without changing anything", async () => {
    const m = model({ board_type: "jetski", skill_level: "advanced" });
    const recommend = vi.fn(async () => result("2026-12-09"));
    const out = await run(m, recommend);
    expect(out.overrides).toEqual({});
    expect(recommend).toHaveBeenCalledTimes(1);
    expect(m.create.mock.calls[1][0].messages.at(-1).content[0].is_error).toBe(true);
  });

  it("rejects null numbers and inverted ranges from the model", async () => {
    for (const input of [{ max_wave_height: null }, { min_wave_height: 6, max_wave_height: 2 }]) {
      const m = model(input);
      const out = await run(m);
      expect(out.overrides).toEqual({});
      expect(m.create.mock.calls[1][0].messages.at(-1).content[0].is_error).toBe(true);
    }
  });

  it("does not widen the range when asked for smaller waves after bigger ones", async () => {
    const out = await askAdvisor({
      profile, overrides: { min_wave_height: 6, max_wave_height: 8 }, message: "smaller", history: [],
      client: model({ max_wave_height: 2 }).client, recommend: vi.fn(async () => result("2026-12-09")),
    });
    expect(out.overrides).toEqual({ max_wave_height: 2 });
  });
});
