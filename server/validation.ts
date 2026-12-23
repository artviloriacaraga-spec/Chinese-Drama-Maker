import { z } from "zod";

export const DRAMA_GENRES = [
  "Historical Chinese Drama",
  "Romance",
  "CEO Romance",
  "Revenge",
  "Fantasy",
  "Wuxia",
  "Xianxia",
  "Palace Intrigue",
  "Modern Romance",
  "Comedy",
  "Mystery",
] as const;

export const CHARACTER_ROLES = [
  "Main Lead (Male)",
  "Main Lead (Female)",
  "Supporting Character",
  "Villain",
  "Emperor",
  "Empress",
  "Princess",
  "Prince",
  "General",
  "Immortal Master",
  "CEO",
  "Assistant",
  "Royal Guard",
  "Narrator",
  "Other",
] as const;

export const VOICE_NAMES = [
  "Kore",
  "Puck",
  "Charon",
  "Fenrir",
  "Zephyr",
] as const;

export const VOICE_LANGUAGES = ["zh-CN", "en-US"] as const;

export const safeUrlSchema = z
  .string()
  .max(2000)
  .refine((val) => {
    if (!val) return true;
    if (val.startsWith("/api/media/") || val.startsWith("/src/assets/")) {
      return !val.includes("..");
    }
    try {
      const parsed = new URL(val);
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
      return false;
    }
  }, "Only http(s) URLs or local studio media paths are allowed");

export const createDramaSchema = z.object({
  title: z.string().trim().min(1).max(160),
  chinese_title: z.string().trim().max(120).optional().default(""),
  genre: z.string().trim().min(1).max(80),
  tone: z.string().trim().max(80).optional().default("Cinematic & Emotional"),
  format_type: z
    .enum(["Short-Form Vertical", "Television Series"])
    .optional()
    .default("Television Series"),
  target_episodes: z.number().int().min(1).max(120).optional().default(12),
  setting_era: z.string().trim().max(120).optional().default(""),
  logline: z.string().trim().max(1000).optional().default(""),
  synopsis: z.string().trim().max(5000).optional().default(""),
  themes: z.string().trim().max(400).optional().default(""),
  visual_style: z.string().trim().max(400).optional().default(""),
  default_language: z.enum(["zh-CN", "en-US", "bilingual"]).optional().default("bilingual"),
  cover_image: safeUrlSchema.optional().default(""),
  status: z.enum(["Draft", "In Production", "Completed"]).optional().default("Draft"),
});

export const updateDramaSchema = createDramaSchema.partial();

export const createCharacterSchema = z.object({
  drama_id: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(120),
  chinese_name: z.string().trim().max(80).optional().default(""),
  gender: z.string().trim().max(40).optional().default("Female"),
  age: z.string().trim().max(40).optional().default("24"),
  role: z.string().trim().max(80).optional().default("Supporting Character"),
  personality: z.string().trim().max(1000).optional().default(""),
  appearance: z.string().trim().max(1000).optional().default(""),
  clothing: z.string().trim().max(1000).optional().default(""),
  backstory: z.string().trim().max(2500).optional().default(""),
  voice_name: z.enum(VOICE_NAMES).optional().default("Kore"),
  voice_language: z.enum(VOICE_LANGUAGES).optional().default("zh-CN"),
  voice_style: z.string().trim().max(240).optional().default("Poised, expressive drama performance"),
  portrait_url: safeUrlSchema.optional().default(""),
  portrait_source: z.enum(["none", "uploaded", "ai"]).optional().default("none"),
  consistency_prompt: z.string().trim().max(1200).optional().default(""),
});

export const updateCharacterSchema = createCharacterSchema.omit({ drama_id: true }).partial();

export const createEpisodeSchema = z.object({
  drama_id: z.string().trim().min(1).max(80),
  episode_number: z.number().int().min(1).max(999),
  title: z.string().trim().min(1).max(180),
  description: z.string().trim().max(2500).optional().default(""),
  status: z.enum(["Outline", "Script Ready", "Voiced", "Edited"]).optional().default("Outline"),
  bg_music_track: z.string().trim().max(300).optional().default("guzheng_mist"),
  bg_music_volume: z.number().min(0).max(1).optional().default(0.22),
  aspect_ratio: z.enum(["16:9", "9:16"]).optional().default("16:9"),
});

export const updateEpisodeSchema = createEpisodeSchema.omit({ drama_id: true }).partial();

export const createSceneSchema = z.object({
  episode_id: z.string().trim().min(1).max(80),
  drama_id: z.string().trim().min(1).max(80),
  scene_order: z.number().int().min(0).max(500).optional().default(1),
  title: z.string().trim().min(1).max(180),
  location: z.string().trim().max(240).optional().default(""),
  time_of_day: z.string().trim().max(60).optional().default("Night"),
  mood: z.string().trim().max(120).optional().default("Tense"),
  narration: z.string().trim().max(3000).optional().default(""),
  description: z.string().trim().max(3500).optional().default(""),
  camera_direction: z.string().trim().max(600).optional().default(""),
  visual_prompt: z.string().trim().max(1600).optional().default(""),
  duration_seconds: z.number().min(2).max(120).optional().default(8),
  transition_type: z.enum(["fade", "cut", "dissolve"]).optional().default("fade"),
  media_url: safeUrlSchema.optional().default(""),
  media_type: z.enum(["none", "image", "video"]).optional().default("none"),
  media_status: z.enum(["unconnected", "ready", "uploaded", "error"]).optional().default("unconnected"),
  bg_music_note: z.string().trim().max(240).optional().default(""),
  sfx_note: z.string().trim().max(240).optional().default(""),
});

export const updateSceneSchema = createSceneSchema.omit({ episode_id: true, drama_id: true }).partial();

export const reorderScenesSchema = z.object({
  ordered_ids: z.array(z.string().trim().min(1).max(80)).min(1).max(200),
});

export const createDialogueSchema = z.object({
  scene_id: z.string().trim().min(1).max(80),
  character_id: z.string().trim().max(80).nullable().optional().default(null),
  speaker_name: z.string().trim().min(1).max(120),
  line_order: z.number().int().min(0).max(500).optional().default(1),
  text: z.string().trim().min(1).max(2000),
  translation_note: z.string().trim().max(2000).optional().default(""),
  emotion: z.string().trim().max(80).optional().default("Neutral"),
  language: z.enum(VOICE_LANGUAGES).optional().default("en-US"),
});

export const updateDialogueSchema = createDialogueSchema.omit({ scene_id: true }).partial();

export const generateDramaSchema = z.object({
  genre: z.enum(DRAMA_GENRES),
  premise: z.string().trim().max(1500).optional().default(""),
  tone: z.string().trim().max(80).optional().default("Cinematic & Emotional"),
  format_type: z
    .enum(["Short-Form Vertical", "Television Series"])
    .optional()
    .default("Television Series"),
  target_episodes: z.number().int().min(1).max(60).optional().default(12),
  language: z.enum(["zh-CN", "en-US", "bilingual"]).optional().default("bilingual"),
  setting_era: z.string().trim().max(120).optional().default(""),
});

export const generateEpisodeScriptSchema = z.object({
  drama_id: z.string().trim().min(1).max(80),
  episode_number: z.number().int().min(1).max(120).optional().default(1),
  episode_focus: z.string().trim().max(1000).optional().default(""),
  scene_count: z.number().int().min(2).max(8).optional().default(4),
  language: z.enum(["zh-CN", "en-US", "bilingual"]).optional().default("bilingual"),
  replace_episode_id: z.string().trim().max(80).optional(),
});

export const regenerateSceneSchema = z.object({
  scene_id: z.string().trim().min(1).max(80),
  instructions: z.string().trim().max(800).optional().default(""),
  language: z.enum(["zh-CN", "en-US", "bilingual"]).optional().default("bilingual"),
});

export const generateVoiceSchema = z.object({
  text: z.string().trim().min(1).max(1500),
  voice_name: z.enum(VOICE_NAMES).optional().default("Kore"),
  language: z.enum(VOICE_LANGUAGES).optional().default("en-US"),
  style: z.string().trim().max(240).optional().default("Expressive Chinese drama voice acting"),
  dialogue_id: z.string().trim().max(80).optional(),
});

export const updateSettingsSchema = z.object({
  default_language: z.enum(["zh-CN", "en-US", "bilingual"]).optional(),
  default_format: z.enum(["Short-Form Vertical", "Television Series"]).optional(),
  default_aspect_ratio: z.enum(["16:9", "9:16"]).optional(),
  subtitle_style: z.enum(["classic-gold", "cinema-white", "lacquer-box"]).optional(),
  export_resolution: z.enum(["720p", "1080p"]).optional(),
  preferred_music_preset: z.string().trim().max(80).optional(),
});
