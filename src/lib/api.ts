import type {
  Character,
  DialogueLine,
  DramaDetail,
  DramaSummary,
  EpisodeItem,
  ProvidersResponse,
  SceneItem,
  StudioSettings,
} from "../types/studio";

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getProviderStatus: () => request<ProvidersResponse>("/api/providers/status"),
  getSettings: () => request<StudioSettings>("/api/settings"),
  updateSettings: (payload: Partial<StudioSettings>) =>
    request<StudioSettings>("/api/settings", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  listDramas: () => request<DramaSummary[]>("/api/dramas"),
  getDrama: (id: string) => request<DramaDetail>(`/api/dramas/${encodeURIComponent(id)}`),
  createDrama: (payload: Partial<DramaSummary>) =>
    request<DramaSummary>("/api/dramas", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateDrama: (id: string, payload: Partial<DramaSummary>) =>
    request<DramaSummary>(`/api/dramas/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteDrama: (id: string) =>
    request<{ deleted: boolean }>(`/api/dramas/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  listCharacters: (dramaId?: string) =>
    request<Character[]>(
      dramaId ? `/api/characters?drama_id=${encodeURIComponent(dramaId)}` : "/api/characters"
    ),
  createCharacter: (payload: Partial<Character> & { drama_id: string; name: string }) =>
    request<Character>("/api/characters", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateCharacter: (id: string, payload: Partial<Character>) =>
    request<Character>(`/api/characters/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteCharacter: (id: string) =>
    request<{ deleted: boolean }>(`/api/characters/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  createEpisode: (payload: Partial<EpisodeItem> & { drama_id: string; episode_number: number; title: string }) =>
    request<EpisodeItem>("/api/episodes", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateEpisode: (id: string, payload: Partial<EpisodeItem>) =>
    request<EpisodeItem>(`/api/episodes/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteEpisode: (id: string) =>
    request<{ deleted: boolean }>(`/api/episodes/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
  reorderScenes: (episodeId: string, orderedIds: string[]) =>
    request<{ reordered: boolean }>(
      `/api/episodes/${encodeURIComponent(episodeId)}/reorder-scenes`,
      {
        method: "PUT",
        body: JSON.stringify({ ordered_ids: orderedIds }),
      }
    ),

  createScene: (payload: Partial<SceneItem> & { episode_id: string; drama_id: string; title: string }) =>
    request<SceneItem>("/api/scenes", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateScene: (id: string, payload: Partial<SceneItem>) =>
    request<SceneItem>(`/api/scenes/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteScene: (id: string) =>
    request<{ deleted: boolean }>(`/api/scenes/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  createDialogue: (
    payload: Partial<DialogueLine> & { scene_id: string; speaker_name: string; text: string }
  ) =>
    request<DialogueLine>("/api/dialogues", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateDialogue: (id: string, payload: Partial<DialogueLine>) =>
    request<DialogueLine>(`/api/dialogues/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteDialogue: (id: string) =>
    request<{ deleted: boolean }>(`/api/dialogues/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  uploadMedia: (dataUrl: string, kind: "image" | "audio" | "media") =>
    request<{ url: string; mime: string; media_type: "image" | "video" | "audio"; size: number }>(
      "/api/upload",
      {
        method: "POST",
        body: JSON.stringify({ data_url: dataUrl, kind }),
      }
    ),

  generateDrama: (payload: {
    genre: string;
    premise: string;
    tone: string;
    format_type: "Short-Form Vertical" | "Television Series";
    target_episodes: number;
    language: "zh-CN" | "en-US" | "bilingual";
    setting_era: string;
  }) =>
    request<{ drama: DramaSummary; characters: Character[]; episodes: EpisodeItem[] }>(
      "/api/ai/generate-drama",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  generateEpisodeScript: (payload: {
    drama_id: string;
    episode_number: number;
    episode_focus: string;
    scene_count: number;
    language: "zh-CN" | "en-US" | "bilingual";
    replace_episode_id?: string;
  }) =>
    request<EpisodeItem>("/api/ai/generate-episode-script", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  regenerateScene: (payload: {
    scene_id: string;
    instructions: string;
    language: "zh-CN" | "en-US" | "bilingual";
  }) =>
    request<SceneItem>("/api/ai/regenerate-scene", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  generateVoice: (payload: {
    text: string;
    voice_name: "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";
    language: "zh-CN" | "en-US";
    style: string;
    dialogue_id?: string;
  }) =>
    request<{
      audio_url: string;
      mime_type: string;
      duration_seconds: number;
      voice_name: string;
      language: string;
    }>("/api/ai/generate-voice", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  tryProviderEndpoint: (kind: "image" | "video" | "music") =>
    request<{ connected: boolean; provider: string; error?: string }>(`/api/ai/${kind}`, {
      method: "POST",
      body: JSON.stringify({}),
    }),
};

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read selected file."));
    reader.readAsDataURL(file);
  });
}
