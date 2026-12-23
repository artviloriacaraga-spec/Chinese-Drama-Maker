export type StudioView =
  | "dashboard"
  | "generator"
  | "projects"
  | "characters"
  | "episodes"
  | "voices"
  | "video"
  | "settings";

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

export type DramaGenre = (typeof DRAMA_GENRES)[number];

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

export const VOICE_OPTIONS: Array<{
  name: "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";
  profile: string;
  genderHint: string;
}> = [
  { name: "Kore", profile: "Poised, clear, expressive lead tone", genderHint: "Female" },
  { name: "Zephyr", profile: "Silky, refined, poised dramatic register", genderHint: "Female" },
  { name: "Charon", profile: "Deep, resonant, commanding baritone", genderHint: "Male" },
  { name: "Fenrir", profile: "Intense, decisive, warm low timbre", genderHint: "Male" },
  { name: "Puck", profile: "Lively, agile, youthful storyteller", genderHint: "Neutral / Male" },
];

export const MUSIC_PRESETS: Array<{
  id: string;
  label: string;
  description: string;
}> = [
  {
    id: "none",
    label: "No Background Score",
    description: "Voice dialogue and narration only",
  },
  {
    id: "guzheng_mist",
    label: "Guzheng Mist (Synth Preset)",
    description: "Gentle pentatonic plucked drone for historical & romance scenes",
  },
  {
    id: "midnight_flute",
    label: "Midnight Flute (Synth Preset)",
    description: "Airy bamboo-inspired pad for mystery & palace intrigue",
  },
  {
    id: "imperial_pulse",
    label: "Imperial Pulse (Synth Preset)",
    description: "Low resonant tension drone for revenge & climax scenes",
  },
];

export interface DramaSummary {
  id: string;
  title: string;
  chinese_title: string;
  genre: string;
  tone: string;
  format_type: "Short-Form Vertical" | "Television Series";
  target_episodes: number;
  setting_era: string;
  logline: string;
  synopsis: string;
  themes: string;
  visual_style: string;
  default_language: "zh-CN" | "en-US" | "bilingual";
  cover_image: string;
  status: "Draft" | "In Production" | "Completed";
  character_count?: number;
  episode_count?: number;
  scene_count?: number;
  created_at: string;
  updated_at: string;
}

export interface Character {
  id: string;
  drama_id: string;
  drama_title?: string;
  name: string;
  chinese_name: string;
  gender: string;
  age: string;
  role: string;
  personality: string;
  appearance: string;
  clothing: string;
  backstory: string;
  voice_name: "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";
  voice_language: "zh-CN" | "en-US";
  voice_style: string;
  portrait_url: string;
  portrait_source: "none" | "uploaded" | "ai";
  consistency_prompt: string;
  created_at: string;
  updated_at: string;
}

export interface DialogueLine {
  id: string;
  scene_id: string;
  character_id: string | null;
  speaker_name: string;
  line_order: number;
  text: string;
  translation_note: string;
  emotion: string;
  language: "zh-CN" | "en-US";
  audio_path: string;
  audio_mime: string;
  audio_duration_sec: number;
  audio_status: "none" | "generated" | "error";
  created_at: string;
}

export interface SceneItem {
  id: string;
  episode_id: string;
  drama_id: string;
  scene_order: number;
  title: string;
  location: string;
  time_of_day: string;
  mood: string;
  narration: string;
  description: string;
  camera_direction: string;
  visual_prompt: string;
  duration_seconds: number;
  transition_type: "fade" | "cut" | "dissolve";
  media_url: string;
  media_type: "none" | "image" | "video";
  media_status: "unconnected" | "ready" | "uploaded" | "error";
  bg_music_note: string;
  sfx_note: string;
  dialogues: DialogueLine[];
  created_at: string;
  updated_at: string;
}

export interface EpisodeItem {
  id: string;
  drama_id: string;
  episode_number: number;
  title: string;
  description: string;
  status: "Outline" | "Script Ready" | "Voiced" | "Edited";
  bg_music_track: string;
  bg_music_volume: number;
  aspect_ratio: "16:9" | "9:16";
  scenes: SceneItem[];
  created_at: string;
  updated_at: string;
}

export interface DramaDetail extends DramaSummary {
  characters: Character[];
  episodes: EpisodeItem[];
}

export interface ProviderStatus {
  id: string;
  name: string;
  provider: string;
  connected: boolean;
  tier: string;
  reason: string;
}

export interface ProvidersResponse {
  providers: {
    story: ProviderStatus;
    voice: ProviderStatus;
    image: ProviderStatus;
    video: ProviderStatus;
    music: ProviderStatus;
  };
  database: {
    engine: string;
    size_bytes: number;
    dramas: number;
    characters: number;
    episodes: number;
    scenes: number;
    voiced_lines: number;
  };
}

export interface StudioSettings {
  default_language: "zh-CN" | "en-US" | "bilingual";
  default_format: "Short-Form Vertical" | "Television Series";
  default_aspect_ratio: "16:9" | "9:16";
  subtitle_style: "classic-gold" | "cinema-white" | "lacquer-box";
  export_resolution: "720p" | "1080p";
  preferred_music_preset: string;
}

export const STATIC_MEDIA_ASSETS = {
  heroPalace: "/src/assets/images/hero_palace_courtyard_1798003823926.jpg",
  wuxiaBamboo: "/src/assets/images/genre_wuxia_bamboo_1798003827315.jpg",
  modernCeo: "/src/assets/images/genre_modern_ceo_1798003825809.jpg",
  xianxiaCloud: "/src/assets/images/genre_xianxia_cloud_1798003827094.jpg",
  palaceLanterns: "/src/assets/images/genre_palace_lanterns_1798003826175.jpg",
};
