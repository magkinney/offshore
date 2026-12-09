import { z } from "zod";
import { findLocation } from "@/lib/locations";
import { BOARD_TYPES, SKILL_LEVELS, WAVE_PREFERENCES } from "@/types";

export const credentialsSchema = z.object({
  email: z.email("Enter a valid email address.").max(200),
  password: z.string().min(8, "Password must be at least 8 characters.").max(72),
});

/** Profile form input. Coordinates come from the server's location list, never the client. */
export const profileFormSchema = z
  .object({
    display_name: z.string().trim().min(1, "Add a display name.").max(60),
    location: z.string().refine((n) => !!findLocation(n), "Choose a listed location."),
    search_radius_miles: z.coerce.number().int().min(5).max(150),
    skill_level: z.enum(SKILL_LEVELS),
    preferred_min_wave_height: z.coerce.number().min(0).max(30),
    preferred_max_wave_height: z.coerce.number().min(0).max(30),
    board_type: z.enum(BOARD_TYPES),
    wave_preference: z.enum(WAVE_PREFERENCES),
  })
  .refine((p) => p.preferred_max_wave_height > p.preferred_min_wave_height, {
    message: "Largest wave size must be bigger than the smallest.",
    path: ["preferred_max_wave_height"],
  })
  .transform((p) => {
    const { lat, lon } = findLocation(p.location)!;
    return { ...p, latitude: lat, longitude: lon };
  });

export const spotIdSchema = z.string().regex(/^[a-z0-9-]{1,120}$/);

/**
 * Temporary, never-persisted changes to a profile. Used for both the URL query
 * and the AI model's tool arguments. Skill level is intentionally absent: it
 * drives safety caps and can only be changed in the saved profile.
 */
export const overridesSchema = z.strictObject({
  date: z.iso.date().optional(),
  min_wave_height: z.coerce.number().min(0).max(30).optional(),
  max_wave_height: z.coerce.number().min(0).max(30).optional(),
  board_type: z.enum(BOARD_TYPES).optional(),
  wave_preference: z.enum(WAVE_PREFERENCES).optional(),
  search_radius_miles: z.coerce.number().int().min(5).max(150).optional(),
});

export type Overrides = z.infer<typeof overridesSchema>;

export const advisorRequestSchema = z.object({
  message: z.string().trim().min(1).max(500),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(2000) }))
    .max(8)
    .default([]),
  overrides: overridesSchema.default({}),
});
