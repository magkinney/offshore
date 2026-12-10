import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getProfile: vi.fn(),
  listSavedSpotIds: vi.fn(),
  fetchDirectory: vi.fn(),
  fetchForecast: vi.fn(),
  redirect: vi.fn((to: string) => {
    throw new Error(`redirect:${to}`);
  }),
}));

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
  notFound: () => {
    throw new Error("not-found");
  },
}));
vi.mock("@/app/actions", () => ({ signOut: vi.fn(), toggleSavedSpot: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  requireUser: async () => ({ supabase: {}, user: { id: "u1" } }),
}));
vi.mock("@/lib/data", () => ({ getProfile: mocks.getProfile, listSavedSpotIds: mocks.listSavedSpotIds }));
vi.mock("@/lib/openswells", () => ({
  fetchDirectory: mocks.fetchDirectory,
  fetchForecast: mocks.fetchForecast,
  fetchForecasts: vi.fn(),
  ForecastRateLimitError: class extends Error {},
}));

const { default: DashboardPage } = await import("@/app/dashboard/page");
const { default: SpotPage } = await import("@/app/spots/[id]/page");
const { default: SpotLayout } = await import("@/app/spots/[id]/layout");

/** A profile read that stays pending until the test releases it. */
function slowProfile() {
  let release!: (value: null) => void;
  mocks.getProfile.mockReturnValue(new Promise((resolve) => (release = resolve)));
  return () => release(null);
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const spotProps = { params: Promise.resolve({ id: "malibu" }), searchParams: Promise.resolve({}) };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listSavedSpotIds.mockResolvedValue([]);
  mocks.fetchDirectory.mockResolvedValue([]);
});

describe("independent reads run in parallel", () => {
  test("dashboard reads saved spots without waiting for the profile", async () => {
    const release = slowProfile();
    const page = DashboardPage({ searchParams: Promise.resolve({}) });
    await tick();
    expect(mocks.listSavedSpotIds).toHaveBeenCalled();
    release();
    await expect(page).rejects.toThrow("redirect:/profile");
  });

  test("spot page starts all three reads at once and still redirects without a profile", async () => {
    const release = slowProfile();
    mocks.fetchDirectory.mockRejectedValue(new Error("directory down"));
    const page = SpotPage(spotProps);
    await tick();
    expect(mocks.listSavedSpotIds).toHaveBeenCalled();
    expect(mocks.fetchDirectory).toHaveBeenCalled();
    release();
    await expect(page).rejects.toThrow("redirect:/profile"); // not "directory down"
    expect(mocks.fetchForecast).not.toHaveBeenCalled();
  });
});

// The layout sits above loading.tsx, so its notFound() can still set a 404 status.
describe("spot layout", () => {
  const layout = (id: string) => SpotLayout({ children: "page", params: Promise.resolve({ id }) });

  beforeEach(() => mocks.fetchDirectory.mockResolvedValue([{ id: "malibu" }]));

  test("renders a known spot", async () => {
    await expect(layout("malibu")).resolves.toBe("page");
  });

  test.each(["not-a-real-spot", "../etc", ""])("rejects %j as not found", async (id) => {
    await expect(layout(id)).rejects.toThrow("not-found");
  });
});
