/**
 * Runs the real migration in an in-process Postgres (PGlite) with a minimal
 * stand-in for Supabase's auth schema, then exercises constraints and RLS.
 */
import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const ALICE = "00000000-0000-0000-0000-00000000000a";
const BOB = "00000000-0000-0000-0000-00000000000b";
const db = new PGlite();

async function as(user: string | null, sql: string) {
  await db.exec(`reset role; select set_config('test.uid', '${user ?? ""}', false);`);
  await db.exec(`set role ${user ? "authenticated" : "anon"}`);
  return db.query<Record<string, unknown>>(sql);
}

const profile = (min = 2, max = 4, uid = "auth.uid()") => `
  insert into surfer_profiles (user_id, display_name, location, latitude, longitude,
    search_radius_miles, skill_level, preferred_min_wave_height,
    preferred_max_wave_height, board_type, wave_preference)
  values (${uid}, 'A', 'Malibu', 34, -118, 30, 'beginner', ${min}, ${max}, 'fish', 'mellow')`;

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    insert into auth.users values ('${ALICE}'), ('${BOB}');
  `);
  // Every migration, in the order Supabase would apply them.
  for (const file of readdirSync("supabase/migrations").sort()) {
    await db.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));
  }
}, 30_000);

describe("schema and row-level security", () => {
  it("rejects an inverted wave range", async () => {
    await expect(as(ALICE, profile(5, 2))).rejects.toThrow(/check constraint/);
  });

  it("isolates profiles between users", async () => {
    await as(ALICE, profile());
    expect((await as(ALICE, "select * from surfer_profiles")).rows).toHaveLength(1);
    expect((await as(BOB, "select * from surfer_profiles")).rows).toHaveLength(0);
    expect((await as(BOB, "update surfer_profiles set display_name = 'x'")).affectedRows).toBe(0);
    await expect(as(BOB, profile(2, 4, `'${ALICE}'`))).rejects.toThrow(/row-level security/);
  });

  it("does not duplicate saved spots", async () => {
    const save = "insert into saved_spots (spot_id) values ('county-line') on conflict do nothing";
    await as(ALICE, save);
    await as(ALICE, save);
    expect((await as(ALICE, "select * from saved_spots")).rows).toHaveLength(1);
  });

  it("stops one user reading, deleting or forging another's saved spots", async () => {
    expect((await as(BOB, "select * from saved_spots")).rows).toHaveLength(0);
    expect((await as(BOB, "delete from saved_spots")).affectedRows).toBe(0);
    await expect(
      as(BOB, `insert into saved_spots (user_id, spot_id) values ('${ALICE}', 'x')`),
    ).rejects.toThrow(/row-level security/);
  });

  it("gives anonymous users nothing", async () => {
    for (const table of ["surfer_profiles", "saved_spots", "advisor_requests"]) {
      await expect(as(null, `select * from ${table}`)).rejects.toThrow(/permission denied/);
    }
    await expect(as(null, "select consume_advisor_request()")).rejects.toThrow(/permission denied/);
  });

  const consume = async (user: string) =>
    (await as(user, "select consume_advisor_request() as ok")).rows[0].ok;
  /** Seed past requests as the table owner. */
  const seed = async (user: string, count: number, age: string) => {
    await db.exec(`reset role; insert into advisor_requests (user_id, created_at)
      select '${user}', now() - interval '${age}' from generate_series(1, ${count})`);
  };
  const clear = () => db.exec("reset role; delete from advisor_requests");

  it("allows 5 advisor requests per 10 minutes per user and hides the counter table", async () => {
    await clear();
    const results = [];
    for (let i = 0; i < 6; i++) results.push(await consume(ALICE));
    expect(results).toEqual([true, true, true, true, true, false]);
    expect(await consume(BOB)).toBe(true);
    await expect(as(ALICE, "delete from advisor_requests")).rejects.toThrow(/permission denied/);
  });

  it("allows 20 per day per user", async () => {
    await clear();
    await seed(ALICE, 19, "2 hours");
    expect(await consume(ALICE)).toBe(true);
    expect(await consume(ALICE)).toBe(false);
  });

  it("allows 100 per day across all users", async () => {
    await clear();
    await seed(ALICE, 99, "2 hours");
    expect(await consume(BOB)).toBe(true);
    expect(await consume(BOB)).toBe(false);
  });
});
