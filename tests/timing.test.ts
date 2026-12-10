import { afterEach, describe, expect, test, vi } from "vitest";
import { askAdvisor } from "@/lib/advisor";
import { timed } from "@/lib/timing";

const capture = () => {
  const lines: string[] = [];
  vi.spyOn(console, "log").mockImplementation((line: string) => void lines.push(line));
  return lines;
};
afterEach(() => vi.restoreAllMocks());

describe("timed", () => {
  test("returns the result and logs name, duration, outcome and counts only", async () => {
    const lines = capture();
    const result = await timed("db.saved.list", async () => ({ data: ["secret-spot"] }), (r) => ({ rows: r.data.length }));
    expect(result).toEqual({ data: ["secret-spot"] });
    expect(JSON.parse(lines[0])).toEqual({ event: "timing", op: "db.saved.list", ms: expect.any(Number), outcome: "ok", rows: 1 });
  });

  test("marks Supabase-style errors", async () => {
    const lines = capture();
    await timed("db.saved.add", async () => ({ error: { message: "duplicate key for user@example.com" } }));
    expect(JSON.parse(lines[0]).outcome).toBe("error");
    expect(lines[0]).not.toContain("example.com");
  });

  test("rethrows the same error without logging its message", async () => {
    const lines = capture();
    const boom = new Error("token abc123 rejected");
    await expect(timed("auth.verify", async () => Promise.reject(boom))).rejects.toBe(boom);
    expect(JSON.parse(lines[0]).outcome).toBe("error");
    expect(lines[0]).not.toContain("abc123");
  });
});

test("advisor timing logs contain no prompt, reply or profile text", async () => {
  const lines = capture();
  const profile = {
    display_name: "Zebedee",
    location: "Malibu",
    latitude: 34.0259,
    longitude: -118.7798,
    search_radius_miles: 30,
    skill_level: "beginner",
    preferred_min_wave_height: 1,
    preferred_max_wave_height: 3,
    board_type: "longboard",
    wave_preference: "mellow",
  } as const;
  await askAdvisor({
    profile,
    overrides: {},
    message: "my private question",
    history: [],
    recommend: async () => ({
      profile,
      today: "2026-12-09",
      date: "2026-12-09",
      dates: [],
      forecasts: new Map(),
      nearbyCount: 0,
      checkedCount: 0,
      gaps: { unavailable: 0, rateLimited: 0, failed: 0 },
      recommendations: [],
    }),
    client: {
      messages: {
        create: async () => ({ stop_reason: "end_turn", content: [{ type: "text", text: "my private reply" }] }),
      },
    } as never,
  });

  const entries = lines.map((l) => JSON.parse(l));
  expect(entries.map((e) => e.op)).toEqual(["advisor.ranking", "advisor.model"]);
  for (const e of entries) expect(Object.keys(e).filter((k) => k !== "call").sort()).toEqual(["event", "ms", "op", "outcome"]);
  expect(lines.join()).not.toMatch(/Zebedee|private|Malibu|34\.0259/);
});
