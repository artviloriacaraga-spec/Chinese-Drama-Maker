import {
  AlertCircle,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Volume2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import type {
  DialogueLine,
  DramaDetail,
  DramaSummary,
  EpisodeItem,
  ProvidersResponse,
  SceneItem,
} from "../types/studio";

interface EpisodesViewProps {
  dramas: DramaSummary[];
  activeDramaId: string | null;
  onSelectDrama: (id: string) => void;
  providers: ProvidersResponse | null;
  onOpenEditor: () => void;
  onDataChanged: () => void;
}

export function EpisodesView({
  dramas,
  activeDramaId,
  onSelectDrama,
  providers,
  onOpenEditor,
  onDataChanged,
}: EpisodesViewProps) {
  const [drama, setDrama] = useState<DramaDetail | null>(null);
  const [selectedEpId, setSelectedEpId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [generatingEp, setGeneratingEp] = useState(false);
  const [regeneratingSceneId, setRegeneratingSceneId] = useState<string | null>(null);
  const [voicingDlgId, setVoicingDlgId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [episodeFocus, setEpisodeFocus] = useState("");
  const [sceneCount, setSceneCount] = useState(4);
  const [scriptLang, setScriptLang] = useState<"zh-CN" | "en-US" | "bilingual">("bilingual");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadDrama = async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const detail = await api.getDrama(id);
      setDrama(detail);
      setScriptLang(detail.default_language || "bilingual");
      if (detail.episodes.length > 0) {
        setSelectedEpId((prev) =>
          detail.episodes.some((e) => e.id === prev) ? prev : detail.episodes[0].id
        );
      } else {
        setSelectedEpId(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load drama episodes.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeDramaId) loadDrama(activeDramaId);
  }, [activeDramaId]);

  const activeEpisode: EpisodeItem | null =
    drama?.episodes.find((e) => e.id === selectedEpId) || null;

  const handleCreateManualEpisode = async () => {
    if (!drama) return;
    const nextNum =
      drama.episodes.reduce((max, e) => Math.max(max, e.episode_number), 0) + 1;
    try {
      const ep = await api.createEpisode({
        drama_id: drama.id,
        episode_number: nextNum,
        title: `Episode ${nextNum}`,
        description: "",
        aspect_ratio: drama.format_type === "Short-Form Vertical" ? "9:16" : "16:9",
      });
      await loadDrama(drama.id);
      setSelectedEpId(ep.id);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add episode.");
    }
  };

  const handleGenerateFullEpisode = async (replaceCurrent = false) => {
    if (!drama) return;
    setGeneratingEp(true);
    setError(null);
    setNotice(null);
    try {
      const targetNum =
        replaceCurrent && activeEpisode
          ? activeEpisode.episode_number
          : drama.episodes.reduce((m, e) => Math.max(m, e.episode_number), 0) + 1;
      const ep = await api.generateEpisodeScript({
        drama_id: drama.id,
        episode_number: targetNum,
        episode_focus: episodeFocus,
        scene_count: sceneCount,
        language: scriptLang,
        replace_episode_id: replaceCurrent && activeEpisode ? activeEpisode.id : undefined,
      });
      setEpisodeFocus("");
      setNotice(`Generated "${ep.title}" with ${ep.scenes.length} scenes.`);
      await loadDrama(drama.id);
      setSelectedEpId(ep.id);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Episode script generation failed.");
    } finally {
      setGeneratingEp(false);
    }
  };

  const handleDeleteEpisode = async (epId: string) => {
    if (!drama) return;
    try {
      await api.deleteEpisode(epId);
      await loadDrama(drama.id);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete episode.");
    }
  };

  const handleSaveEpisodeMeta = async () => {
    if (!activeEpisode) return;
    setSavingId(activeEpisode.id);
    try {
      await api.updateEpisode(activeEpisode.id, {
        title: activeEpisode.title,
        description: activeEpisode.description,
        status: activeEpisode.status,
      });
      setNotice("Episode saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save episode.");
    } finally {
      setSavingId(null);
    }
  };

  const updateLocalScene = (sceneId: string, patch: Partial<SceneItem>) => {
    setDrama((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        episodes: prev.episodes.map((ep) =>
          ep.id === selectedEpId
            ? {
                ...ep,
                scenes: ep.scenes.map((sc) =>
                  sc.id === sceneId ? { ...sc, ...patch } : sc
                ),
              }
            : ep
        ),
      };
    });
  };

  const handleAddScene = async () => {
    if (!drama || !activeEpisode) return;
    try {
      await api.createScene({
        episode_id: activeEpisode.id,
        drama_id: drama.id,
        scene_order: activeEpisode.scenes.length + 1,
        title: `Scene ${activeEpisode.scenes.length + 1}`,
        location: "Imperial Courtyard",
        time_of_day: "Night",
        mood: "Tense",
        duration_seconds: 8,
      });
      await loadDrama(drama.id);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add scene.");
    }
  };

  const handleSaveScene = async (scene: SceneItem) => {
    setSavingId(scene.id);
    setError(null);
    try {
      await api.updateScene(scene.id, {
        title: scene.title,
        location: scene.location,
        time_of_day: scene.time_of_day,
        mood: scene.mood,
        narration: scene.narration,
        description: scene.description,
        camera_direction: scene.camera_direction,
        visual_prompt: scene.visual_prompt,
        duration_seconds: Number(scene.duration_seconds) || 8,
        bg_music_note: scene.bg_music_note,
        sfx_note: scene.sfx_note,
      });
      setNotice(`Saved "${scene.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save scene.");
    } finally {
      setSavingId(null);
    }
  };

  const handleRegenerateScene = async (sceneId: string) => {
    if (!drama) return;
    setRegeneratingSceneId(sceneId);
    setError(null);
    try {
      const updated = await api.regenerateScene({
        scene_id: sceneId,
        instructions: "Increase dramatic tension, sharpen dialogue, and enrich visual direction.",
        language: scriptLang,
      });
      updateLocalScene(sceneId, updated);
      setNotice(`Regenerated scene "${updated.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Scene regeneration failed.");
    } finally {
      setRegeneratingSceneId(null);
    }
  };

  const handleDeleteScene = async (sceneId: string) => {
    if (!drama) return;
    try {
      await api.deleteScene(sceneId);
      await loadDrama(drama.id);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete scene.");
    }
  };

  const handleAddDialogue = async (scene: SceneItem) => {
    if (!drama) return;
    const defaultChar = drama.characters[0];
    try {
      const line = await api.createDialogue({
        scene_id: scene.id,
        character_id: defaultChar?.id || null,
        speaker_name: defaultChar?.name || "Narrator",
        line_order: scene.dialogues.length + 1,
        text: "Enter dialogue line...",
        language: defaultChar?.voice_language || "en-US",
        emotion: "Calm",
      });
      updateLocalScene(scene.id, { dialogues: [...scene.dialogues, line] });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add dialogue line.");
    }
  };

  const updateLocalDialogue = (
    sceneId: string,
    dlgId: string,
    patch: Partial<DialogueLine>
  ) => {
    setDrama((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        episodes: prev.episodes.map((ep) =>
          ep.id === selectedEpId
            ? {
                ...ep,
                scenes: ep.scenes.map((sc) =>
                  sc.id === sceneId
                    ? {
                        ...sc,
                        dialogues: sc.dialogues.map((d) =>
                          d.id === dlgId ? { ...d, ...patch } : d
                        ),
                      }
                    : sc
                ),
              }
            : ep
        ),
      };
    });
  };

  const handleSaveDialogue = async (dlg: DialogueLine) => {
    setSavingId(dlg.id);
    try {
      await api.updateDialogue(dlg.id, {
        speaker_name: dlg.speaker_name,
        character_id: dlg.character_id,
        text: dlg.text,
        translation_note: dlg.translation_note,
        emotion: dlg.emotion,
        language: dlg.language,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save dialogue.");
    } finally {
      setSavingId(null);
    }
  };

  const handleGenerateLineVoice = async (sceneId: string, dlg: DialogueLine) => {
    setVoicingDlgId(dlg.id);
    setError(null);
    try {
      const char = drama?.characters.find(
        (c) => c.id === dlg.character_id || c.name.toLowerCase() === dlg.speaker_name.toLowerCase()
      );
      const res = await api.generateVoice({
        text: dlg.text,
        voice_name: char?.voice_name || "Kore",
        language: dlg.language,
        style: `${char?.voice_style || "Chinese drama performance"}. Emotion: ${dlg.emotion}`,
        dialogue_id: dlg.id,
      });
      updateLocalDialogue(sceneId, dlg.id, {
        audio_path: res.audio_url,
        audio_mime: res.mime_type,
        audio_duration_sec: res.duration_seconds,
        audio_status: "generated",
      });
      const audio = new Audio(res.audio_url);
      await audio.play().catch(() => {});
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Voice synthesis failed.");
    } finally {
      setVoicingDlgId(null);
    }
  };

  const handleDeleteDialogue = async (scene: SceneItem, dlgId: string) => {
    try {
      await api.deleteDialogue(dlgId);
      updateLocalScene(scene.id, {
        dialogues: scene.dialogues.filter((d) => d.id !== dlgId),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete dialogue.");
    }
  };

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-3xl font-semibold text-[#F5EFE6] sm:text-4xl">
            Story & Episode Manager
          </h1>
          <p className="mt-1 text-sm text-[#A69A8D]">
            Generate episode scripts, edit dialogue and narration, regenerate individual scenes,
            and synthesize character voices.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeDramaId || ""}
            onChange={(e) => onSelectDrama(e.target.value)}
            className="border border-white/[0.12] bg-[#141111] px-3 py-2 text-sm text-[#F5EFE6] focus:border-[#D4A84F] focus:outline-none"
          >
            {dramas.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>
          <button
            onClick={onOpenEditor}
            className="bg-[#991B1B] px-4 py-2 text-sm font-medium text-white hover:bg-[#B91C1C] whitespace-nowrap"
          >
            Open Video Editor
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 border border-[#DC2626]/50 bg-[#2A1010] p-3 text-sm text-[#FCA5A5]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="border border-[#D4A84F]/35 bg-[#1B1811] px-4 py-2.5 text-xs text-[#E9CD8C]">
          {notice}
        </div>
      )}

      {loading || !drama ? (
        <div className="border border-white/[0.08] bg-[#141111] p-10 text-center text-sm text-[#A69A8D]">
          {dramas.length === 0
            ? "Create a drama project first to write episodes."
            : "Loading episode scripts..."}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Episodes Sidebar */}
          <div className="space-y-4 lg:col-span-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#A69A8D] tabular-nums">
                {drama.episodes.length} Episodes
              </span>
              <button
                onClick={handleCreateManualEpisode}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#E9CD8C] hover:text-[#F5EFE6]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Episode
              </button>
            </div>

            <div className="divide-y divide-white/[0.07] border border-white/[0.08] bg-[#141111]">
              {drama.episodes.length === 0 ? (
                <div className="p-4 text-xs text-[#877C72]">No episodes yet.</div>
              ) : (
                drama.episodes.map((ep) => {
                  const active = ep.id === selectedEpId;
                  return (
                    <button
                      key={ep.id}
                      onClick={() => setSelectedEpId(ep.id)}
                      className={`block w-full p-3.5 text-left transition-colors ${
                        active ? "bg-[#991B1B]/25" : "hover:bg-white/[0.03]"
                      }`}
                    >
                      <div className="font-mono text-xs text-[#D4A84F] tabular-nums">
                        Episode {ep.episode_number} · {ep.status}
                      </div>
                      <div className="mt-0.5 truncate text-sm font-medium text-[#F5EFE6]">
                        {ep.title}
                      </div>
                      <div className="mt-0.5 text-xs text-[#877C72] tabular-nums">
                        {ep.scenes.length} scene{ep.scenes.length === 1 ? "" : "s"}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* AI Script Generator Panel */}
            <div className="space-y-3 border border-[#D4A84F]/25 bg-[#141111] p-4">
              <div className="text-sm font-medium text-[#F5EFE6]">AI Script Generator</div>
              <textarea
                rows={3}
                value={episodeFocus}
                onChange={(e) => setEpisodeFocus(e.target.value)}
                placeholder="Plot focus or twist for this episode..."
                className="w-full border border-white/[0.12] bg-[#0C0A0A] px-2.5 py-2 text-xs text-[#F5EFE6] placeholder:text-[#6B6158] focus:border-[#D4A84F] focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={sceneCount}
                  onChange={(e) => setSceneCount(Number(e.target.value))}
                  className="border border-white/[0.12] bg-[#0C0A0A] px-2 py-1.5 text-xs text-[#F5EFE6]"
                >
                  {[2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n} Scenes
                    </option>
                  ))}
                </select>
                <select
                  value={scriptLang}
                  onChange={(e) =>
                    setScriptLang(e.target.value as "zh-CN" | "en-US" | "bilingual")
                  }
                  className="border border-white/[0.12] bg-[#0C0A0A] px-2 py-1.5 text-xs text-[#F5EFE6]"
                >
                  <option value="bilingual">Bilingual</option>
                  <option value="en-US">English</option>
                  <option value="zh-CN">Mandarin</option>
                </select>
              </div>
              <button
                disabled={generatingEp || !providers?.providers.story.connected}
                onClick={() => handleGenerateFullEpisode(false)}
                className="flex w-full items-center justify-center gap-2 bg-[#B91C1C] px-3 py-2 text-xs font-semibold text-white hover:bg-[#DC2626] disabled:opacity-50"
              >
                {generatingEp && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Generate New Episode
              </button>
              {activeEpisode && (
                <button
                  disabled={generatingEp || !providers?.providers.story.connected}
                  onClick={() => handleGenerateFullEpisode(true)}
                  className="w-full border border-[#D4A84F]/40 px-3 py-2 text-xs font-medium text-[#E9CD8C] hover:bg-[#D4A84F]/10 disabled:opacity-50"
                >
                  Write / Replace Episode {activeEpisode.episode_number}
                </button>
              )}
              {!providers?.providers.story.connected && (
                <div className="text-xs text-[#E9CD8C]">
                  Story AI API is not connected on the server.
                </div>
              )}
            </div>
          </div>

          {/* Active Episode Script Editor */}
          <div className="space-y-6 lg:col-span-9">
            {!activeEpisode ? (
              <div className="border border-white/[0.08] bg-[#141111] p-10 text-center text-sm text-[#A69A8D]">
                Select or generate an episode to begin editing scenes and dialogue.
              </div>
            ) : (
              <>
                <div className="space-y-4 border border-white/[0.08] bg-[#141111] p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex-1">
                      <input
                        type="text"
                        value={activeEpisode.title}
                        onChange={(e) =>
                          setDrama((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  episodes: prev.episodes.map((ep) =>
                                    ep.id === activeEpisode.id
                                      ? { ...ep, title: e.target.value }
                                      : ep
                                  ),
                                }
                              : prev
                          )
                        }
                        className="w-full border-b border-white/[0.12] bg-transparent pb-1 font-editorial text-2xl font-semibold text-[#F5EFE6] focus:border-[#D4A84F] focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={activeEpisode.status}
                        onChange={(e) =>
                          setDrama((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  episodes: prev.episodes.map((ep) =>
                                    ep.id === activeEpisode.id
                                      ? {
                                          ...ep,
                                          status: e.target.value as EpisodeItem["status"],
                                        }
                                      : ep
                                  ),
                                }
                              : prev
                          )
                        }
                        className="border border-white/[0.12] bg-[#0C0A0A] px-2.5 py-2 text-xs text-[#F5EFE6]"
                      >
                        <option value="Outline">Outline</option>
                        <option value="Script Ready">Script Ready</option>
                        <option value="Voiced">Voiced</option>
                        <option value="Edited">Edited</option>
                      </select>
                      <button
                        onClick={handleSaveEpisodeMeta}
                        disabled={savingId === activeEpisode.id}
                        className="inline-flex items-center gap-1.5 border border-[#D4A84F]/40 px-3 py-2 text-xs font-medium text-[#E9CD8C] hover:bg-[#D4A84F]/10"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Save
                      </button>
                      <button
                        onClick={() => handleDeleteEpisode(activeEpisode.id)}
                        className="border border-white/[0.12] p-2 text-[#A69A8D] hover:border-[#DC2626]/60 hover:text-[#FCA5A5]"
                        title="Delete episode"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    value={activeEpisode.description}
                    onChange={(e) =>
                      setDrama((prev) =>
                        prev
                          ? {
                              ...prev,
                              episodes: prev.episodes.map((ep) =>
                                ep.id === activeEpisode.id
                                  ? { ...ep, description: e.target.value }
                                  : ep
                              ),
                            }
                          : prev
                      )
                    }
                    placeholder="Episode description and cliffhanger..."
                    className="w-full border border-white/[0.08] bg-[#0C0A0A] px-3 py-2 text-sm text-[#DDD3C6] focus:border-[#D4A84F] focus:outline-none"
                  />
                </div>

                {/* Scenes */}
                <div className="space-y-5">
                  {activeEpisode.scenes.map((scene, idx) => (
                    <div
                      key={scene.id}
                      className="space-y-4 border border-white/[0.08] bg-[#141111] p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-3">
                        <div className="flex flex-1 items-center gap-3 min-w-0">
                          <span className="font-mono text-xs text-[#D4A84F] tabular-nums shrink-0">
                            Scene {String(idx + 1).padStart(2, "0")}
                          </span>
                          <input
                            type="text"
                            value={scene.title}
                            onChange={(e) =>
                              updateLocalScene(scene.id, { title: e.target.value })
                            }
                            className="flex-1 bg-transparent font-editorial text-xl font-semibold text-[#F5EFE6] focus:outline-none"
                          />
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => handleRegenerateScene(scene.id)}
                            disabled={
                              regeneratingSceneId === scene.id ||
                              !providers?.providers.story.connected
                            }
                            className="inline-flex items-center gap-1 border border-white/[0.12] px-2.5 py-1.5 text-xs text-[#DDD3C6] hover:border-[#D4A84F]/50 disabled:opacity-50"
                          >
                            {regeneratingSceneId === scene.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="h-3.5 w-3.5" />
                            )}
                            Regenerate
                          </button>
                          <button
                            onClick={() => handleSaveScene(scene)}
                            disabled={savingId === scene.id}
                            className="inline-flex items-center gap-1 bg-[#991B1B] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#B91C1C]"
                          >
                            <Save className="h-3.5 w-3.5" />
                            Save
                          </button>
                          <button
                            onClick={() => handleDeleteScene(scene.id)}
                            className="p-1.5 text-[#877C72] hover:text-[#FCA5A5]"
                            title="Delete scene"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                        <input
                          type="text"
                          value={scene.location}
                          onChange={(e) =>
                            updateLocalScene(scene.id, { location: e.target.value })
                          }
                          placeholder="Location"
                          className="border border-white/[0.1] bg-[#0C0A0A] px-2.5 py-1.5 text-xs text-[#F5EFE6] sm:col-span-2"
                        />
                        <input
                          type="text"
                          value={scene.time_of_day}
                          onChange={(e) =>
                            updateLocalScene(scene.id, { time_of_day: e.target.value })
                          }
                          placeholder="Time of day"
                          className="border border-white/[0.1] bg-[#0C0A0A] px-2.5 py-1.5 text-xs text-[#F5EFE6]"
                        />
                        <input
                          type="number"
                          min={2}
                          max={60}
                          value={scene.duration_seconds}
                          onChange={(e) =>
                            updateLocalScene(scene.id, {
                              duration_seconds: Number(e.target.value) || 8,
                            })
                          }
                          title="Duration in seconds"
                          className="border border-white/[0.1] bg-[#0C0A0A] px-2.5 py-1.5 font-mono text-xs text-[#F5EFE6] tabular-nums"
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="text-xs text-[#877C72]">Narration</label>
                          <textarea
                            rows={2}
                            value={scene.narration}
                            onChange={(e) =>
                              updateLocalScene(scene.id, { narration: e.target.value })
                            }
                            className="mt-1 w-full border border-white/[0.08] bg-[#0C0A0A] px-3 py-2 text-xs leading-relaxed text-[#E9CD8C]"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-[#877C72]">Scene Description</label>
                          <textarea
                            rows={2}
                            value={scene.description}
                            onChange={(e) =>
                              updateLocalScene(scene.id, { description: e.target.value })
                            }
                            className="mt-1 w-full border border-white/[0.08] bg-[#0C0A0A] px-3 py-2 text-xs leading-relaxed text-[#DDD3C6]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-xs text-[#877C72]">
                          Dialogue Lines ({scene.dialogues.length})
                        </label>
                        <div className="mt-2 divide-y divide-white/[0.06] border border-white/[0.07] bg-[#0C0A0A]">
                          {scene.dialogues.map((dlg) => (
                            <div key={dlg.id} className="space-y-2 p-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  type="text"
                                  value={dlg.speaker_name}
                                  onChange={(e) =>
                                    updateLocalDialogue(scene.id, dlg.id, {
                                      speaker_name: e.target.value,
                                    })
                                  }
                                  className="w-36 border border-white/[0.1] bg-[#141111] px-2 py-1 text-xs font-medium text-[#E9CD8C]"
                                />
                                <input
                                  type="text"
                                  value={dlg.emotion}
                                  onChange={(e) =>
                                    updateLocalDialogue(scene.id, dlg.id, {
                                      emotion: e.target.value,
                                    })
                                  }
                                  placeholder="Emotion"
                                  className="w-32 border border-white/[0.1] bg-[#141111] px-2 py-1 text-xs text-[#A69A8D]"
                                />
                                <select
                                  value={dlg.language}
                                  onChange={(e) =>
                                    updateLocalDialogue(scene.id, dlg.id, {
                                      language: e.target.value as "zh-CN" | "en-US",
                                    })
                                  }
                                  className="border border-white/[0.1] bg-[#141111] px-2 py-1 text-xs text-[#F5EFE6]"
                                >
                                  <option value="zh-CN">Mandarin</option>
                                  <option value="en-US">English</option>
                                </select>
                                <div className="ml-auto flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleSaveDialogue(dlg)}
                                    className="border border-white/[0.1] px-2 py-1 text-xs text-[#A69A8D] hover:text-[#F5EFE6]"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    disabled={
                                      voicingDlgId === dlg.id ||
                                      !providers?.providers.voice.connected
                                    }
                                    onClick={() => handleGenerateLineVoice(scene.id, dlg)}
                                    className="inline-flex items-center gap-1 border border-[#D4A84F]/40 px-2 py-1 text-xs text-[#E9CD8C] hover:bg-[#D4A84F]/10 disabled:opacity-50"
                                  >
                                    {voicingDlgId === dlg.id ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                      <Volume2 className="h-3 w-3" />
                                    )}
                                    Voice
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteDialogue(scene, dlg.id)}
                                    className="p-1 text-[#877C72] hover:text-[#FCA5A5]"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                              <textarea
                                rows={2}
                                value={dlg.text}
                                onChange={(e) =>
                                  updateLocalDialogue(scene.id, dlg.id, {
                                    text: e.target.value,
                                  })
                                }
                                className="w-full border border-white/[0.08] bg-[#141111] px-2.5 py-1.5 text-sm text-[#F5EFE6]"
                              />
                              <input
                                type="text"
                                value={dlg.translation_note}
                                onChange={(e) =>
                                  updateLocalDialogue(scene.id, dlg.id, {
                                    translation_note: e.target.value,
                                  })
                                }
                                placeholder="Subtitle translation / note (optional)"
                                className="w-full border border-white/[0.06] bg-transparent px-2 py-1 text-xs text-[#877C72]"
                              />
                              {dlg.audio_path && (
                                <audio controls src={dlg.audio_path} className="h-8 w-full max-w-sm" />
                              )}
                            </div>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleAddDialogue(scene)}
                          className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#E9CD8C] hover:text-[#F5EFE6]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add Dialogue Line
                        </button>
                      </div>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={handleAddScene}
                    className="flex w-full items-center justify-center gap-2 border border-dashed border-white/[0.16] py-3.5 text-sm font-medium text-[#A69A8D] hover:border-[#D4A84F]/50 hover:text-[#F5EFE6]"
                  >
                    <Plus className="h-4 w-4" />
                    Add Manual Scene
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
