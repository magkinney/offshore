import type { BoardType, SkillLevel } from "@/types";

/**
 * Hand-curated general guidance for well-known Southern California breaks,
 * keyed by OpenSwells spot id. It is not from OpenSwells and has not been
 * verified by a local expert. Spots not listed here are treated as unknown.
 */
export interface SpotMetadata {
  breakType: string;
  /** Lowest skill level the spot typically suits. */
  minSkill: SkillLevel;
  boards: BoardType[];
  character: "mellow" | "punchy";
}

const LOG: BoardType[] = ["longboard", "soft-top", "mid-length"];
const PERFORMANCE: BoardType[] = ["shortboard", "fish"];

export const SPOT_METADATA: Record<string, SpotMetadata> = {
  "rincon-usa-california-santa-barbara": { breakType: "Right point break", minSkill: "intermediate", boards: ["longboard", "mid-length", "fish", "shortboard"], character: "mellow" },
  leadbetter: { breakType: "Point break", minSkill: "beginner", boards: LOG, character: "mellow" },
  mondos: { breakType: "Gentle reef and sand", minSkill: "beginner", boards: LOG, character: "mellow" },
  "county-line": { breakType: "Reef and beach break", minSkill: "intermediate", boards: ["mid-length", "fish", "shortboard", "longboard"], character: "punchy" },
  "malibu-first-point": { breakType: "Right point break", minSkill: "beginner", boards: LOG, character: "mellow" },
  "topanga-point": { breakType: "Right point break", minSkill: "intermediate", boards: ["longboard", "mid-length", "fish", "shortboard"], character: "mellow" },
  "el-porto": { breakType: "Beach break", minSkill: "intermediate", boards: [...PERFORMANCE, "mid-length"], character: "punchy" },
  "huntington-pier": { breakType: "Pier beach break", minSkill: "intermediate", boards: [...PERFORMANCE, "mid-length"], character: "punchy" },
  "the-wedge-usa-california-orange-county": { breakType: "Heavy shorebreak", minSkill: "advanced", boards: ["shortboard"], character: "punchy" },
  doheny: { breakType: "Sheltered reef and sand", minSkill: "beginner", boards: LOG, character: "mellow" },
  trestles: { breakType: "Cobblestone point", minSkill: "intermediate", boards: [...PERFORMANCE, "mid-length"], character: "punchy" },
  "san-onofre": { breakType: "Rolling reef", minSkill: "beginner", boards: LOG, character: "mellow" },
  swamis: { breakType: "Right reef point", minSkill: "intermediate", boards: ["longboard", "mid-length", "fish", "shortboard"], character: "mellow" },
  "blacks-beach": { breakType: "Powerful beach break", minSkill: "advanced", boards: [...PERFORMANCE], character: "punchy" },
  "la-jolla-shores": { breakType: "Gentle beach break", minSkill: "beginner", boards: LOG, character: "mellow" },
  tourmaline: { breakType: "Soft reef break", minSkill: "beginner", boards: LOG, character: "mellow" },
};
