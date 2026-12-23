import { GoogleGenAI } from "@google/genai";

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

export function isPaidMediaEnabled(): boolean {
  return isGeminiConfigured() && process.env.ENABLE_PAID_MEDIA_MODELS === "true";
}

function createTextClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: { "User-Agent": "aistudio-build" },
    },
  });
}

function createAudioClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    apiVersion: "v1beta",
    httpOptions: {
      headers: { "User-Agent": "aistudio-build" },
    },
  });
}

let cachedTextClient: GoogleGenAI | null = null;
let cachedAudioClient: GoogleGenAI | null = null;
let lastKeyFingerprint = "";

function keyFingerprint(): string {
  const k = process.env.GEMINI_API_KEY ?? "";
  return `${k.length}:${k.slice(-4)}`;
}

function getAi(): GoogleGenAI {
  const fp = keyFingerprint();
  if (!cachedTextClient || fp !== lastKeyFingerprint) {
    cachedTextClient = createTextClient();
    cachedAudioClient = createAudioClient();
    lastKeyFingerprint = fp;
  }
  return cachedTextClient;
}

function getAudioAi(): GoogleGenAI {
  const fp = keyFingerprint();
  if (!cachedAudioClient || fp !== lastKeyFingerprint) {
    cachedTextClient = createTextClient();
    cachedAudioClient = createAudioClient();
    lastKeyFingerprint = fp;
  }
  return cachedAudioClient;
}

export function getProviderStatuses() {
  const geminiReady = isGeminiConfigured();
  const paidReady = isPaidMediaEnabled();
  return {
    story: {
      id: "story",
      name: "AI Story & Script Generator",
      provider: "Gemini Helium (Server-side)",
      connected: geminiReady,
      tier: "Free tier compatible",
      reason: geminiReady
        ? "Connected and ready to generate storylines, characters, episodes, and scripts."
        : "GEMINI_API_KEY is not configured in the server environment.",
    },
    voice: {
      id: "voice",
      name: "AI Voice Generator (Mandarin & English)",
      provider: "Gemini 3.8 Flash Lite TTS",
      connected: geminiReady,
      tier: "Free tier compatible",
      reason: geminiReady
        ? "Connected and ready to synthesize Mandarin (zh-CN) and English (en-US) character voices as WAV audio."
        : "GEMINI_API_KEY is not configured in the server environment.",
    },
    image: {
      id: "image",
      name: "AI Character Portrait Generator",
      provider: "Gemini 3.1 Flash Lite Image",
      connected: paidReady,
      tier: "Requires billing-enabled API key",
      reason: paidReady
        ? "Enabled via server configuration."
        : "Not connected on the free initial setup. Upload custom portraits anytime, or enable billing-supported image generation on the server (ENABLE_PAID_MEDIA_MODELS=true).",
    },
    video: {
      id: "video",
      name: "AI Video Scene Generator",
      provider: "Gemini Omni 1.2 Flash",
      connected: paidReady,
      tier: "Requires billing-enabled API key",
      reason: paidReady
        ? "Enabled via server configuration."
        : "Not connected on the free initial setup. Scene visual prompts are ready for external video tools, and you can upload images/videos and export assembled WebM episodes directly in the Video Editor.",
    },
    music: {
      id: "music",
      name: "AI Background Music Generator",
      provider: "Lyria 4",
      connected: paidReady,
      tier: "Requires billing-enabled API key",
      reason: paidReady
        ? "Enabled via server configuration."
        : "Not connected on the free initial setup. Built-in procedural Chinese ambient synth presets and custom MP3/WAV upload are available immediately.",
    },
  };
}

export class AiServiceError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 500, code = "AI_ERROR") {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

function translateAiError(err: unknown): AiServiceError {
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes("API_KEY_INVALID") || message.includes("400") && message.toLowerCase().includes("api key")) {
    return new AiServiceError(
      "The configured API key was rejected by the AI service. Check Settings > Secrets on the host platform.",
      400,
      "API_KEY_INVALID"
    );
  }
  if (message.includes("PERMISSION_DENIED") || message.includes("403")) {
    return new AiServiceError(
      "Access denied by the AI service. Verify your API key permissions in Settings > Secrets.",
      403,
      "PERMISSION_DENIED"
    );
  }
  if (message.includes("RESOURCE_EXHAUSTED") || message.includes("429")) {
    return new AiServiceError(
      "AI service quota reached. Wait a moment and retry, or check billing quota in Settings > Secrets.",
      429,
      "RESOURCE_EXHAUSTED"
    );
  }
  if (err instanceof AiServiceError) return err;
  return new AiServiceError(message || "AI generation failed.", 502, "UPSTREAM_ERROR");
}

async function withRetry<T>(fn: () => Promise<T>, retries = 1): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (i < retries && (msg.includes("503") || msg.includes("timeout") || msg.includes("ECONNRESET"))) {
        await new Promise((r) => setTimeout(r, 700 * (i + 1)));
        continue;
      }
      break;
    }
  }
  throw translateAiError(lastErr);
}

export interface GeneratedDramaPayload {
  title: string;
  chinese_title: string;
  setting_era: string;
  logline: string;
  synopsis: string;
  themes: string;
  visual_style: string;
  characters: Array<{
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
    voice_style: string;
  }>;
  episodes: Array<{
    episode_number: number;
    title: string;
    description: string;
  }>;
}

export async function generateDramaConcept(params: {
  genre: string;
  premise: string;
  tone: string;
  format_type: string;
  target_episodes: number;
  language: string;
  setting_era: string;
}): Promise<GeneratedDramaPayload> {
  if (!isGeminiConfigured()) {
    throw new AiServiceError(
      "AI Story Generator is not connected. Set GEMINI_API_KEY in the server environment (Settings > Secrets).",
      503,
      "NOT_CONNECTED"
    );
  }

  const ai = getAi();
  const languageGuide =
    params.language === "zh-CN"
      ? "Write titles, logline, synopsis, and episode titles primarily in Simplified Chinese, with natural English names only where helpful."
      : params.language === "en-US"
      ? "Write everything in natural English while keeping authentic Chinese character names and providing a Chinese title."
      : "Write English titles and descriptions paired with an authentic Simplified Chinese title and Chinese character names.";

  const episodePreviewCount = Math.min(Math.max(params.target_episodes, 3), 6);

  const prompt = `Create an original, compelling Chinese drama series concept.
Genre: ${params.genre}
Format: ${params.format_type}
Tone: ${params.tone}
Setting/Era preference: ${params.setting_era || "Choose the most authentic setting for this genre"}
Planned total episodes: ${params.target_episodes}
User premise / inspiration: ${params.premise || "Surprise me with an unforgettable, high-stakes hook suited for this genre"}
Language instruction: ${languageGuide}

Include:
- An unforgettable title and authentic chinese_title (Simplified Chinese characters)
- Rich 1-2 sentence logline and detailed multi-paragraph synopsis with central conflict, romantic/emotional stakes, and twists
- 3 to 4 distinct core characters (leads, supporting ally, antagonist/ruler) with vivid Chinese appearance, costume/clothing details for visual continuity, distinct voice_name chosen from ['Kore','Puck','Charon','Fenrir','Zephyr'], and voice_style
- ${episodePreviewCount} compelling opening episode outlines (episode_number, title, description) ending each with a dramatic cliffhanger.`;

  return withRetry(async () => {
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      input: prompt,
      system_instruction:
        "You are an acclaimed showrunner and head screenwriter for prestige Chinese television dramas and gripping short-form Chinese vertical dramas. Output strictly valid JSON matching the requested schema.",
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            title: { type: "string" },
            chinese_title: { type: "string" },
            setting_era: { type: "string" },
            logline: { type: "string" },
            synopsis: { type: "string" },
            themes: { type: "string" },
            visual_style: { type: "string" },
            characters: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  chinese_name: { type: "string" },
                  gender: { type: "string" },
                  age: { type: "string" },
                  role: { type: "string" },
                  personality: { type: "string" },
                  appearance: { type: "string" },
                  clothing: { type: "string" },
                  backstory: { type: "string" },
                  voice_name: {
                    type: "string",
                    enum: ["Kore", "Puck", "Charon", "Fenrir", "Zephyr"],
                  },
                  voice_style: { type: "string" },
                },
                required: [
                  "name",
                  "chinese_name",
                  "gender",
                  "age",
                  "role",
                  "personality",
                  "appearance",
                  "clothing",
                  "backstory",
                  "voice_name",
                  "voice_style",
                ],
              },
            },
            episodes: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  episode_number: { type: "integer" },
                  title: { type: "string" },
                  description: { type: "string" },
                },
                required: ["episode_number", "title", "description"],
              },
            },
          },
          required: [
            "title",
            "chinese_title",
            "setting_era",
            "logline",
            "synopsis",
            "themes",
            "visual_style",
            "characters",
            "episodes",
          ],
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      throw new AiServiceError("The AI service returned an empty story response.", 502, "EMPTY_RESPONSE");
    }
    return JSON.parse(raw) as GeneratedDramaPayload;
  });
}

export interface GeneratedEpisodeScript {
  title: string;
  description: string;
  scenes: Array<{
    title: string;
    location: string;
    time_of_day: string;
    mood: string;
    narration: string;
    description: string;
    camera_direction: string;
    visual_prompt: string;
    duration_seconds: number;
    bg_music_note: string;
    sfx_note: string;
    dialogues: Array<{
      speaker_name: string;
      text: string;
      translation_note: string;
      emotion: string;
      language: "zh-CN" | "en-US";
    }>;
  }>;
}

export async function generateEpisodeScript(params: {
  drama: {
    title: string;
    chinese_title: string;
    genre: string;
    tone: string;
    setting_era: string;
    synopsis: string;
    visual_style: string;
  };
  characters: Array<{
    name: string;
    chinese_name: string;
    role: string;
    personality: string;
    appearance: string;
    clothing: string;
  }>;
  episode_number: number;
  episode_focus: string;
  scene_count: number;
  language: string;
}): Promise<GeneratedEpisodeScript> {
  if (!isGeminiConfigured()) {
    throw new AiServiceError(
      "AI Script Generator is not connected. Set GEMINI_API_KEY in the server environment (Settings > Secrets).",
      503,
      "NOT_CONNECTED"
    );
  }

  const ai = getAi();
  const castList =
    params.characters.length > 0
      ? params.characters
          .map(
            (c) =>
              `- ${c.name}${c.chinese_name ? ` (${c.chinese_name})` : ""} — ${c.role}. Personality: ${c.personality}. Look: ${c.appearance}. Outfit: ${c.clothing}`
          )
          .join("\n")
      : "Create fitting dialogue using the drama's leads.";

  const dialogueLangRule =
    params.language === "zh-CN"
      ? "Write dialogue `text` in natural dramatic Simplified Chinese (`language: 'zh-CN'`), and put English subtitle translation in `translation_note`."
      : params.language === "en-US"
      ? "Write dialogue `text` in natural, emotionally rich English (`language: 'en-US'`), and put an optional Simplified Chinese line in `translation_note`."
      : "Mix natural bilingual lines: use `zh-CN` for key iconic Mandarin lines (with English in `translation_note`) and `en-US` for accessible English scenes (with Chinese in `translation_note`).";

  const prompt = `Write Episode ${params.episode_number} of the Chinese drama "${params.drama.title}" (${params.drama.chinese_title}).
Genre: ${params.drama.genre}
Tone: ${params.drama.tone}
Era/Setting: ${params.drama.setting_era}
Visual Style: ${params.drama.visual_style}
Series Synopsis: ${params.drama.synopsis}
Episode Focus / Plot Beat: ${params.episode_focus || "Build dramatic momentum, character chemistry, and end on an arresting cliffhanger."}

Cast:
${castList}

Generate exactly ${params.scene_count} distinct cinematic scenes in order. For each scene include:
- atmospheric narration, vivid physical scene description, camera direction
- a detailed AI video/image ` + "`visual_prompt`" + ` that explicitly repeats the Chinese actors' appearance and costume descriptions for cross-scene consistency
- realistic duration_seconds (between 6 and 18 seconds per scene)
- bg_music_note and sfx_note
- 2 to 3 crisp, playable dialogue lines using exact character names from the Cast list above.
${dialogueLangRule}`;

  return withRetry(async () => {
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      input: prompt,
      system_instruction:
        "You are a senior screenwriter for hit Chinese dramas. Craft tight, emotionally charged scenes with vivid visual direction and authentic spoken dialogue. Return valid JSON only.",
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            title: { type: "string" },
            description: { type: "string" },
            scenes: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  title: { type: "string" },
                  location: { type: "string" },
                  time_of_day: { type: "string" },
                  mood: { type: "string" },
                  narration: { type: "string" },
                  description: { type: "string" },
                  camera_direction: { type: "string" },
                  visual_prompt: { type: "string" },
                  duration_seconds: { type: "number" },
                  bg_music_note: { type: "string" },
                  sfx_note: { type: "string" },
                  dialogues: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        speaker_name: { type: "string" },
                        text: { type: "string" },
                        translation_note: { type: "string" },
                        emotion: { type: "string" },
                        language: { type: "string", enum: ["zh-CN", "en-US"] },
                      },
                      required: ["speaker_name", "text", "translation_note", "emotion", "language"],
                    },
                  },
                },
                required: [
                  "title",
                  "location",
                  "time_of_day",
                  "mood",
                  "narration",
                  "description",
                  "camera_direction",
                  "visual_prompt",
                  "duration_seconds",
                  "bg_music_note",
                  "sfx_note",
                  "dialogues",
                ],
              },
            },
          },
          required: ["title", "description", "scenes"],
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      throw new AiServiceError("The AI service returned an empty script response.", 502, "EMPTY_RESPONSE");
    }
    return JSON.parse(raw) as GeneratedEpisodeScript;
  });
}

export async function regenerateSingleScene(params: {
  dramaTitle: string;
  genre: string;
  scene: {
    title: string;
    location: string;
    time_of_day: string;
    mood: string;
    description: string;
    narration: string;
  };
  characters: Array<{ name: string; role: string; appearance: string; clothing: string }>;
  instructions: string;
  language: string;
}): Promise<GeneratedEpisodeScript["scenes"][number]> {
  if (!isGeminiConfigured()) {
    throw new AiServiceError(
      "AI Script Generator is not connected. Set GEMINI_API_KEY in the server environment (Settings > Secrets).",
      503,
      "NOT_CONNECTED"
    );
  }

  const ai = getAi();
  const prompt = `Rewrite and elevate this single scene from the ${params.genre} Chinese drama "${params.dramaTitle}".
Current scene: "${params.scene.title}" at ${params.scene.location} (${params.scene.time_of_day}, mood: ${params.scene.mood}).
Current summary: ${params.scene.description}
Director revision notes: ${params.instructions || "Sharpen the dramatic tension, deepen visual imagery, and make dialogue punchier."}
Cast available: ${params.characters.map((c) => `${c.name} (${c.role}; ${c.appearance}; ${c.clothing})`).join(" | ")}
Language preference: ${params.language} (for zh-CN use Simplified Chinese in text and English in translation_note; for en-US use English in text).`;

  return withRetry(async () => {
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      input: prompt,
      system_instruction: "You are a prestige Chinese drama script doctor. Output strictly valid JSON.",
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            title: { type: "string" },
            location: { type: "string" },
            time_of_day: { type: "string" },
            mood: { type: "string" },
            narration: { type: "string" },
            description: { type: "string" },
            camera_direction: { type: "string" },
            visual_prompt: { type: "string" },
            duration_seconds: { type: "number" },
            bg_music_note: { type: "string" },
            sfx_note: { type: "string" },
            dialogues: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  speaker_name: { type: "string" },
                  text: { type: "string" },
                  translation_note: { type: "string" },
                  emotion: { type: "string" },
                  language: { type: "string", enum: ["zh-CN", "en-US"] },
                },
                required: ["speaker_name", "text", "translation_note", "emotion", "language"],
              },
            },
          },
          required: [
            "title",
            "location",
            "time_of_day",
            "mood",
            "narration",
            "description",
            "camera_direction",
            "visual_prompt",
            "duration_seconds",
            "bg_music_note",
            "sfx_note",
            "dialogues",
          ],
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      throw new AiServiceError("The AI service returned an empty scene rewrite.", 502, "EMPTY_RESPONSE");
    }
    return JSON.parse(raw) as GeneratedEpisodeScript["scenes"][number];
  });
}

export async function synthesizeSpeechWav(params: {
  text: string;
  voice_name: "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";
  language: "zh-CN" | "en-US";
  style: string;
}): Promise<{ wavBuffer: Buffer; mimeType: string; estimatedSeconds: number }> {
  if (!isGeminiConfigured()) {
    throw new AiServiceError(
      "AI Voice Generator is not connected. Set GEMINI_API_KEY in the server environment (Settings > Secrets).",
      503,
      "NOT_CONNECTED"
    );
  }

  const audioAi = getAudioAi();
  return withRetry(async () => {
    const interaction = await audioAi.interactions.create({
      model: "gemini-3.8-flash-lite-tts",
      input: [
        {
          type: "text",
          text: params.text,
          annotations: [
            {
              type: "speech_metadata",
              style: params.style || "Expressive Chinese television drama acting",
            },
          ],
        },
      ],
      response_format: { type: "audio" },
      generation_config: {
        speech_config: [
          {
            language: params.language,
            voice: params.voice_name,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      throw new AiServiceError("Voice synthesis returned no audio data.", 502, "EMPTY_AUDIO");
    }
    const wavBuffer = Buffer.from(audio.data, "base64");
    // 24kHz mono 16-bit PCM = 48000 bytes/sec minus 44-byte RIFF header
    const payloadBytes = Math.max(0, wavBuffer.length - 44);
    const estimatedSeconds = Math.max(0.5, Number((payloadBytes / 48000).toFixed(2)));
    return {
      wavBuffer,
      mimeType: audio.mime_type || "audio/wav",
      estimatedSeconds,
    };
  });
}
