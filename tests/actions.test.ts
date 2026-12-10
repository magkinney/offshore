import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(),
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  requireUser: vi.fn(),
  saveSpot: vi.fn(),
  unsaveSpot: vi.fn(),
}));

vi.mock("next/cache", () => ({
  refresh: mocks.refresh,
  revalidatePath: mocks.revalidatePath,
  revalidateTag: mocks.revalidateTag,
}));
vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ requireUser: mocks.requireUser, createClient: vi.fn() }));
vi.mock("@/lib/data", () => ({
  saveSpot: mocks.saveSpot,
  unsaveSpot: mocks.unsaveSpot,
  upsertProfile: vi.fn(),
}));

const { toggleSavedSpot } = await import("@/app/actions");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireUser.mockResolvedValue({ supabase: {}, user: { id: "u1" } });
  mocks.saveSpot.mockResolvedValue({ error: null });
  mocks.unsaveSpot.mockResolvedValue({ error: null });
});

describe("toggleSavedSpot", () => {
  test.each([true, false])("save=%s refreshes the page without expiring cached forecasts", async (save) => {
    expect(await toggleSavedSpot("malibu", save)).toEqual({});
    expect(save ? mocks.saveSpot : mocks.unsaveSpot).toHaveBeenCalledWith({}, "u1", "malibu");
    expect(mocks.refresh).toHaveBeenCalledOnce();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
    expect(mocks.revalidateTag).not.toHaveBeenCalled();
  });

  test("a database error is reported and nothing is refreshed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.saveSpot.mockResolvedValue({ error: { message: "nope" } });
    expect(await toggleSavedSpot("malibu", true)).toEqual({ error: "Could not update saved spots." });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  test("a signed-out caller writes nothing", async () => {
    mocks.requireUser.mockRejectedValue(new Error("redirect:/login"));
    await expect(toggleSavedSpot("malibu", true)).rejects.toThrow("redirect:/login");
    expect(mocks.saveSpot).not.toHaveBeenCalled();
  });
});
