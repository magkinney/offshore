import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

// Supabase is in us-west-2; pdx1 is the Vercel region next to it.
test("functions run next to the database", () => {
  const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  expect(config.regions).toEqual(["pdx1"]);
});
