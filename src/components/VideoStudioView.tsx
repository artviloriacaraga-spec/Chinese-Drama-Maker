import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  Film,
  Loader2,
  Music,
  Pause,
  Play,
  Upload,
  Video,
} from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { api, readFileAsDataUrl } from "../lib/api";
import {
  exportEpisodeToWebM,
  startAmbientSynth,
  type AmbientPlayerHandle,
} from "../lib/videoExporter";
import {
  MUSIC_PRESETS,
  type DramaDetail,
  type DramaSummary,
  type EpisodeItem,
  type ProvidersResponse,
  type SceneItem,
  type StudioSettings,
} from "../types/studio";

interface VideoStudioViewProps {
  dramas: DramaSummary[];
  activeDramaId: string | null;
  onSelectDrama: (id: string) => void;
  providers: ProvidersResponse | null;
  settings: StudioSettings;
}

export function VideoStudioView({
  dramas,
  activeDramaId,
  onSelectDrama,
  providers,
  settings,
}: VideoStudioViewProps) {
  const [drama, setDrama] = useState<DramaDetail | null>(null);
  const [selectedEpId, setSelectedEpId] = useState<string | null>(null);
  const [activeSceneIdx, setActiveSceneIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [currentSubtitle, setCurrentSubtitle] = useState<{
    speaker: string;
    text: string;
    translation: string;
  } | null>(null);

  const [uploadingSceneId, setUploadingSceneId] = useState<string | null>(null);
  const [uploadingMusic, setUploadingMusic] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<{ label: string; pct: number } | null>(null);
  const [exportedUrl, setExportedUrl] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const playTimerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const ambientRef = useRef<AmbientPlayerHandle | null>(null);
  const customMusicRef = useRef<HTMLAudioElement | null>(null);

  const stopPlayback = () => {
    setIsPlaying(false);
    setCurrentSubtitle(null);
    if (playTimerRef.current) {
      window.clearTimeout(playTimerRef.current);
      playTimerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (ambientRef.current) {
      ambientRef.current.stop();
      ambientRef.current = null;
    }
    if (customMusicRef.current) {
      customMusicRef.current.pause();
      customMusicRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopPlayback();
      audioCtxRef.current?.close().catch(() => {});
    };
  }, []);

  const loadDrama = async (id: string) => {
    stopPlayback();
    setError(null);
    try {
      const detail = await api.getDrama(id);
      setDrama(detail);
      if (detail.episodes.length > 0) {
        setSelectedEpId((prev) =>
          detail.episodes.some((e) => e.id === prev) ? prev : detail.episodes[0].id
        );
      } else {
        setSelectedEpId(null);
      }
      setActiveSceneIdx(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load episode studio.");
    }
  };

  useEffect(() => {
    if (activeDramaId) loadDrama(activeDramaId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDramaId]);

  const activeEpisode: EpisodeItem | null =
    drama?.episodes.find((e) => e.id === selectedEpId) || null;
  const scenes = activeEpisode?.scenes || [];
  const activeScene: SceneItem | null = scenes[activeSceneIdx] || null;

  const totalRuntime = scenes.reduce((acc, s) => acc + (Number(s.duration_seconds) || 8), 0);

  const playSequenceFrom = (startIndex: number) => {
    if (!activeEpisode || scenes.length === 0) return;
    stopPlayback();
    setIsPlaying(true);

    // Start background music (custom upload or Web Audio synth preset)
    if (activeEpisode.bg_music_track?.startsWith("/api/media/")) {
      const music = new Audio(activeEpisode.bg_music_track);
      music.loop = true;
      music.volume = activeEpisode.bg_music_volume;
      music.play().catch(() => {});
      customMusicRef.current = music;
    } else if (activeEpisode.bg_music_track && activeEpisode.bg_music_track !== "none") {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = audioCtxRef.current || new AudioCtx();
      audioCtxRef.current = ctx;
      ctx.resume().catch(() => {});
      ambientRef.current = startAmbientSynth(
        ctx,
        ctx.destination,
        activeEpisode.bg_music_track,
        activeEpisode.bg_music_volume
      );
    }

    const runScene = (idx: number) => {
      if (idx >= scenes.length) {
        stopPlayback();
        return;
      }
      setActiveSceneIdx(idx);
      const sc = scenes[idx];
      const cues =
        sc.dialogues.length > 0
          ? sc.dialogues.map((d) => ({
              speaker: d.speaker_name,
              text: d.text,
              translation: d.translation_note || "",
              audioPath: d.audio_status === "generated" ? d.audio_path : "",
            }))
          : sc.narration
          ? [{ speaker: "Narrator", text: sc.narration, translation: "", audioPath: "" }]
          : [];

      if (cues.length === 0) {
        setCurrentSubtitle(null);
        playTimerRef.current = window.setTimeout(
          () => runScene(idx + 1),
          Math.max(2, sc.duration_seconds) * 1000
        );
        return;
      }

      const runCue = (cIdx: number) => {
        if (cIdx >= cues.length) {
          runScene(idx + 1);
          return;
        }
        const cue = cues[cIdx];
        setCurrentSubtitle({
          speaker: cue.speaker,
          text: cue.text,
          translation: cue.translation,
        });
        if (cue.audioPath) {
          const aud = new Audio(cue.audioPath);
          audioRef.current = aud;
          aud.onended = () => {
            playTimerRef.current = window.setTimeout(() => runCue(cIdx + 1), 350);
          };
          aud.onerror = () => {
            playTimerRef.current = window.setTimeout(() => runCue(cIdx + 1), 3000);
          };
          aud.play().catch(() => {
            playTimerRef.current = window.setTimeout(() => runCue(cIdx + 1), 3000);
          });
        } else {
          const fallbackMs = Math.max(
            2600,
            Math.round((Math.max(4, sc.duration_seconds) * 1000) / cues.length)
          );
          playTimerRef.current = window.setTimeout(() => runCue(cIdx + 1), fallbackMs);
        }
      };
      runCue(0);
    };

    runScene(startIndex);
  };

  const handleReorder = async (index: number, direction: -1 | 1) => {
    if (!activeEpisode || !drama) return;
    const target = index + direction;
    if (target < 0 || target >= scenes.length) return;
    const next = [...scenes];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setActiveSceneIdx(target);
    setDrama((prev) =>
      prev
        ? {
            ...prev,
            episodes: prev.episodes.map((ep) =>
              ep.id === activeEpisode.id ? { ...ep, scenes: next } : ep
            ),
          }
        : prev
    );
    await api.reorderScenes(
      activeEpisode.id,
      next.map((s) => s.id)
    );
  };

  const handleSceneMediaUpload = async (
    sceneId: string,
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file || !drama) return;
    setUploadingSceneId(sceneId);
    setError(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const uploaded = await api.uploadMedia(dataUrl, "media");
      await api.updateScene(sceneId, {
        media_url: uploaded.url,
        media_type: uploaded.media_type === "video" ? "video" : "image",
        media_status: "uploaded",
      });
      await loadDrama(drama.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Scene media upload failed.");
    } finally {
      setUploadingSceneId(null);
      e.target.value = "";
    }
  };

  const handleMusicUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeEpisode) return;
    setUploadingMusic(true);
    setError(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const uploaded = await api.uploadMedia(dataUrl, "audio");
      await api.updateEpisode(activeEpisode.id, { bg_music_track: uploaded.url });
      setDrama((prev) =>
        prev
          ? {
              ...prev,
              episodes: prev.episodes.map((ep) =>
                ep.id === activeEpisode.id
                  ? { ...ep, bg_music_track: uploaded.url }
                  : ep
              ),
            }
          : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Music upload failed.");
    } finally {
      setUploadingMusic(false);
      e.target.value = "";
    }
  };

  const handleUpdateEpisodeAudio = async (patch: Partial<EpisodeItem>) => {
    if (!activeEpisode) return;
    await api.updateEpisode(activeEpisode.id, patch);
    setDrama((prev) =>
      prev
        ? {
            ...prev,
            episodes: prev.episodes.map((ep) =>
              ep.id === activeEpisode.id ? { ...ep, ...patch } : ep
            ),
          }
        : prev
    );
  };

  const handleTryProvider = async (kind: "video" | "music") => {
    setAiNotice(null);
    try {
      await api.tryProviderEndpoint(kind);
    } catch (err) {
      setAiNotice(err instanceof Error ? err.message : "Provider not connected.");
    }
  };

  const handleExportVideo = async () => {
    if (!activeEpisode || !drama) return;
    stopPlayback();
    setExporting(true);
    setError(null);
    if (exportedUrl) {
      URL.revokeObjectURL(exportedUrl);
      setExportedUrl(null);
    }
    try {
      const blob = await exportEpisodeToWebM({
        episode: activeEpisode,
        dramaTitle: drama.title,
        subtitleStyle: settings.subtitle_style,
        resolution: settings.export_resolution,
        includeSubtitles: showSubtitles,
        onProgress: (label, pct) => setExportProgress({ label, pct }),
      });
      const url = URL.createObjectURL(blob);
      setExportedUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Video export failed.");
    } finally {
      setExporting(false);
    }
  };

  const copyText = async (text: string, id: string) => {
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1600);
  };

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-3xl font-semibold text-[#F5EFE6] sm:text-4xl">
            Scene & Video Editor
          </h1>
          <p className="mt-1 text-sm text-[#A69A8D]">
            Arrange scenes, upload clips or artwork, preview synced Mandarin/English voices and
            subtitles, add background music, and export a WebM episode.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeDramaId || ""}
            onChange={(e) => onSelectDrama(e.target.value)}
            className="border border-white/[0.12] bg-[#141111] px-3 py-2 text-sm text-[#F5EFE6]"
          >
            {dramas.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>
          {drama && drama.episodes.length > 0 && (
            <select
              value={selectedEpId || ""}
              onChange={(e) => {
                stopPlayback();
                setSelectedEpId(e.target.value);
                setActiveSceneIdx(0);
              }}
              className="border border-white/[0.12] bg-[#141111] px-3 py-2 text-sm text-[#F5EFE6]"
            >
              {drama.episodes.map((ep) => (
                <option key={ep.id} value={ep.id}>
                  Ep {ep.episode_number}: {ep.title}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 border border-[#DC2626]/50 bg-[#2A1010] p-3 text-sm text-[#FCA5A5]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {aiNotice && (
        <div className="flex items-start gap-2.5 border border-[#D4A84F]/40 bg-[#1A1515] p-3 text-xs leading-relaxed text-[#E9CD8C]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{aiNotice}</span>
        </div>
      )}

      {!activeEpisode || scenes.length === 0 ? (
        <div className="border border-white/[0.08] bg-[#141111] p-12 text-center">
          <Film className="mx-auto h-8 w-8 text-[#877C72]" />
          <p className="mt-3 text-sm text-[#A69A8D]">
            Select an episode with at least one scene to preview, sequence, and export video.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Preview Monitor + Controls */}
          <div className="space-y-4 xl:col-span-8">
            <div className="overflow-hidden border border-[#D4A84F]/25 bg-[#0C0A0A]">
              <div
                className={`relative mx-auto w-full bg-[#0C0A0A] ${
                  activeEpisode.aspect_ratio === "9:16"
                    ? "max-w-[360px] aspect-[9/16]"
                    : "aspect-[16/9]"
                }`}
              >
                {activeScene?.media_url ? (
                  activeScene.media_type === "video" ? (
                    <video
                      key={activeScene.media_url}
                      src={activeScene.media_url}
                      className="h-full w-full object-cover"
                      autoPlay={isPlaying}
                      muted
                      loop
                      controls
                    />
                  ) : (
                    <img
                      src={activeScene.media_url}
                      alt={activeScene.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  )
                ) : (
                  <div className="flex h-full flex-col items-center justify-center bg-gradient-to-br from-[#1C1010] via-[#0C0A0A] to-[#261210] p-8 text-center">
                    <div className="text-xs text-[#D4A84F]">{drama?.title}</div>
                    <div className="mt-2 font-editorial text-2xl font-semibold text-[#F5EFE6]">
                      {activeScene?.title}
                    </div>
                    <div className="mt-1 text-xs text-[#877C72]">
                      No scene video/image attached yet
                    </div>
                  </div>
                )}

                <div
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/85 via-black/35 to-transparent"
                  aria-hidden="true"
                />

                {showSubtitles && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-5 px-6 text-center">
                    {currentSubtitle ? (
                      <>
                        <div className="text-xs font-semibold text-[#E9CD8C]">
                          {currentSubtitle.speaker}
                        </div>
                        <div
                          className={`mt-0.5 text-sm font-semibold sm:text-base ${
                            settings.subtitle_style === "classic-gold"
                              ? "text-[#F7E5B7]"
                              : "text-white"
                          }`}
                        >
                          {currentSubtitle.text}
                        </div>
                        {currentSubtitle.translation && (
                          <div className="mt-0.5 text-xs text-[#DDD3C6]/85">
                            {currentSubtitle.translation}
                          </div>
                        )}
                      </>
                    ) : activeScene?.narration ? (
                      <div className="text-xs text-[#DDD3C6]/90 sm:text-sm">
                        {activeScene.narration}
                      </div>
                    ) : null}
                  </div>
                )}
              </div>

              {/* Transport Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] bg-[#141111] px-4 py-3">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => (isPlaying ? stopPlayback() : playSequenceFrom(activeSceneIdx))}
                    className="inline-flex items-center gap-1.5 bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#DC2626] whitespace-nowrap"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="h-3.5 w-3.5" /> Stop Preview
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" /> Play Sequence
                      </>
                    )}
                  </button>
                  <button
                    onClick={() => setShowSubtitles((v) => !v)}
                    className={`border px-3 py-2 text-xs font-medium whitespace-nowrap ${
                      showSubtitles
                        ? "border-[#D4A84F]/50 text-[#E9CD8C]"
                        : "border-white/[0.12] text-[#A69A8D]"
                    }`}
                  >
                    Subtitles: {showSubtitles ? "On" : "Off"}
                  </button>
                </div>

                <div className="flex items-center gap-3 text-xs text-[#A69A8D] tabular-nums">
                  <span>
                    Scene {activeSceneIdx + 1}/{scenes.length}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Est. {totalRuntime}s</span>
                  <span aria-hidden="true">·</span>
                  <button
                    disabled={exporting}
                    onClick={handleExportVideo}
                    className="inline-flex items-center gap-1.5 border border-[#D4A84F]/50 bg-[#1A1515] px-3 py-2 text-xs font-medium text-[#E9CD8C] hover:bg-[#D4A84F]/15 disabled:opacity-60 whitespace-nowrap"
                  >
                    {exporting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    Export WebM
                  </button>
                </div>
              </div>
            </div>

            {exportProgress && (
              <div className="space-y-2 border border-[#D4A84F]/30 bg-[#141111] p-4">
                <div className="flex items-center justify-between text-xs text-[#E9CD8C]">
                  <span>{exportProgress.label}</span>
                  <span className="font-mono tabular-nums">{exportProgress.pct}%</span>
                </div>
                <div className="h-1.5 w-full bg-[#231C1B]">
                  <div
                    className="h-full bg-[#B91C1C] transition-all duration-200"
                    style={{ width: `${exportProgress.pct}%` }}
                  />
                </div>
                {exportedUrl && !exporting && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <span className="text-xs text-[#DDD3C6]">
                      Finished episode video is ready to download.
                    </span>
                    <a
                      href={exportedUrl}
                      download={`${drama?.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-ep${activeEpisode.episode_number}.webm`}
                      className="inline-flex items-center gap-1.5 bg-[#991B1B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B91C1C]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download WebM Video
                    </a>
                  </div>
                )}
              </div>
            )}

            {/* Episode Audio & Format Bar */}
            <div className="grid grid-cols-1 gap-4 border border-white/[0.08] bg-[#141111] p-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs text-[#A69A8D]">Background Music</label>
                <select
                  value={
                    activeEpisode.bg_music_track?.startsWith("/api/media/")
                      ? "custom"
                      : activeEpisode.bg_music_track
                  }
                  onChange={(e) => {
                    if (e.target.value !== "custom") {
                      handleUpdateEpisodeAudio({ bg_music_track: e.target.value });
                    }
                  }}
                  className="mt-1 w-full border border-white/[0.12] bg-[#0C0A0A] px-2.5 py-2 text-xs text-[#F5EFE6]"
                >
                  {MUSIC_PRESETS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                  {activeEpisode.bg_music_track?.startsWith("/api/media/") && (
                    <option value="custom">Uploaded Audio Track</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#A69A8D]">
                  Music Volume ({Math.round(activeEpisode.bg_music_volume * 100)}%)
                </label>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={activeEpisode.bg_music_volume}
                  onChange={(e) =>
                    handleUpdateEpisodeAudio({ bg_music_volume: Number(e.target.value) })
                  }
                  className="mt-3 w-full accent-[#B91C1C]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A69A8D]">Aspect Ratio</label>
                <select
                  value={activeEpisode.aspect_ratio}
                  onChange={(e) =>
                    handleUpdateEpisodeAudio({
                      aspect_ratio: e.target.value as "16:9" | "9:16",
                    })
                  }
                  className="mt-1 w-full border border-white/[0.12] bg-[#0C0A0A] px-2.5 py-2 text-xs text-[#F5EFE6]"
                >
                  <option value="16:9">16:9 Widescreen Series</option>
                  <option value="9:16">9:16 Vertical Short Drama</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:col-span-3">
                <label className="inline-flex cursor-pointer items-center gap-1.5 border border-white/[0.14] px-3 py-1.5 text-xs font-medium text-[#F5EFE6] hover:border-[#D4A84F]/60">
                  {uploadingMusic ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  Upload MP3/WAV Score
                  <input
                    type="file"
                    accept="audio/mpeg,audio/wav,audio/ogg"
                    className="hidden"
                    onChange={handleMusicUpload}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => handleTryProvider("music")}
                  className="inline-flex items-center gap-1.5 border border-[#D4A84F]/35 px-3 py-1.5 text-xs text-[#E9CD8C] hover:bg-[#D4A84F]/10"
                >
                  <Music className="h-3.5 w-3.5" />
                  AI Music{" "}
                  {providers?.providers.music.connected ? "" : "(Unconnected)"}
                </button>
              </div>
            </div>
          </div>

          {/* Scene Sequence Timeline + Active Scene Media Inspector */}
          <div className="space-y-4 xl:col-span-4">
            <div className="text-xs font-medium text-[#A69A8D] tabular-nums">
              Scene Sequence ({scenes.length})
            </div>
            <div className="divide-y divide-white/[0.07] border border-white/[0.08] bg-[#141111]">
              {scenes.map((sc, idx) => {
                const active = idx === activeSceneIdx;
                return (
                  <div
                    key={sc.id}
                    className={`flex items-center gap-3 p-3 ${
                      active ? "bg-[#991B1B]/25" : "hover:bg-white/[0.03]"
                    }`}
                  >
                    <button
                      onClick={() => setActiveSceneIdx(idx)}
                      className="flex flex-1 items-center gap-3 text-left min-w-0"
                    >
                      <span className="font-mono text-xs text-[#D4A84F] tabular-nums shrink-0">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-[#F5EFE6]">
                          {sc.title}
                        </div>
                        <div className="truncate text-xs text-[#877C72] tabular-nums">
                          {sc.duration_seconds}s ·{" "}
                          {sc.media_url ? sc.media_type : "No visual"} ·{" "}
                          {sc.dialogues.filter((d) => d.audio_status === "generated").length}/
                          {sc.dialogues.length} voiced
                        </div>
                      </div>
                    </button>
                    <div className="flex flex-col gap-0.5 shrink-0">
                      <button
                        disabled={idx === 0}
                        onClick={() => handleReorder(idx, -1)}
                        className="p-1 text-[#A69A8D] hover:text-[#F5EFE6] disabled:opacity-30"
                        aria-label="Move scene earlier"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        disabled={idx === scenes.length - 1}
                        onClick={() => handleReorder(idx, 1)}
                        className="p-1 text-[#A69A8D] hover:text-[#F5EFE6] disabled:opacity-30"
                        aria-label="Move scene later"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {activeScene && (
              <div className="space-y-3 border border-white/[0.08] bg-[#141111] p-4">
                <div className="font-editorial text-xl font-semibold text-[#F5EFE6]">
                  {activeScene.title}
                </div>
                <div className="text-xs text-[#877C72]">
                  {activeScene.location} · {activeScene.time_of_day} · {activeScene.mood}
                </div>

                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 bg-[#991B1B] px-3 py-2 text-xs font-medium text-white hover:bg-[#B91C1C]">
                    {uploadingSceneId === activeScene.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    Upload Scene Media
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,video/mp4,video/webm"
                      className="hidden"
                      onChange={(e) => handleSceneMediaUpload(activeScene.id, e)}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => handleTryProvider("video")}
                    className="inline-flex items-center gap-1.5 border border-[#D4A84F]/40 px-3 py-2 text-xs font-medium text-[#E9CD8C] hover:bg-[#D4A84F]/10"
                  >
                    <Video className="h-3.5 w-3.5" />
                    AI Video{" "}
                    {providers?.providers.video.connected ? "" : "(Unconnected)"}
                  </button>
                </div>

                {activeScene.visual_prompt && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[#A69A8D]">
                        Scene Video Prompt
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(activeScene.visual_prompt, activeScene.id)}
                        className="inline-flex items-center gap-1 text-xs text-[#E9CD8C]"
                      >
                        {copiedId === activeScene.id ? (
                          <>
                            <Check className="h-3 w-3" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" /> Copy
                          </>
                        )}
                      </button>
                    </div>
                    <div className="border border-white/[0.08] bg-[#0C0A0A] p-2.5 font-mono text-xs leading-relaxed text-[#DDD3C6]">
                      {activeScene.visual_prompt}
                    </div>
                  </div>
                )}

                {(activeScene.bg_music_note || activeScene.sfx_note) && (
                  <div className="space-y-1 border-t border-white/[0.06] pt-2 text-xs text-[#877C72]">
                    {activeScene.bg_music_note && <div>Score cue: {activeScene.bg_music_note}</div>}
                    {activeScene.sfx_note && <div>SFX cue: {activeScene.sfx_note}</div>}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
