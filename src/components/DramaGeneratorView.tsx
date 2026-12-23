import { AlertCircle, CheckCircle2, Loader2, PenLine } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api } from "../lib/api";
import {
  DRAMA_GENRES,
  type DramaGenre,
  type ProvidersResponse,
} from "../types/studio";

interface DramaGeneratorViewProps {
  initialGenre?: DramaGenre;
  providers: ProvidersResponse | null;
  onCreated: (dramaId: string) => void;
}

const TONES = [
  "Cinematic & Emotional",
  "Suspenseful & Dramatic",
  "Sweeping & Poetic",
  "Intense Revenge Thriller",
  "Witty & Romantic",
  "Dark & Mysterious",
  "Epic & Heroic",
];

export function DramaGeneratorView({
  initialGenre,
  providers,
  onCreated,
}: DramaGeneratorViewProps) {
  const [mode, setMode] = useState<"ai" | "manual">("ai");
  const [genre, setGenre] = useState<DramaGenre>(initialGenre || "Palace Intrigue");
  const [formatType, setFormatType] = useState<"Short-Form Vertical" | "Television Series">(
    "Television Series"
  );
  const [targetEpisodes, setTargetEpisodes] = useState(12);
  const [language, setLanguage] = useState<"zh-CN" | "en-US" | "bilingual">("bilingual");
  const [tone, setTone] = useState(TONES[0]);
  const [settingEra, setSettingEra] = useState("");
  const [premise, setPremise] = useState("");

  // Manual creation fields
  const [manualTitle, setManualTitle] = useState("");
  const [manualChineseTitle, setManualChineseTitle] = useState("");
  const [manualLogline, setManualLogline] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const storyConnected = Boolean(providers?.providers.story.connected);

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const result = await api.generateDrama({
        genre,
        premise,
        tone,
        format_type: formatType,
        target_episodes: targetEpisodes,
        language,
        setting_era: settingEra,
      });
      setSuccessMsg(
        `Created "${result.drama.title}" with ${result.characters.length} characters and ${result.episodes.length} opening episodes.`
      );
      setTimeout(() => onCreated(result.drama.id), 450);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Story generation failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleManualCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!manualTitle.trim()) {
      setError("Enter a drama title.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const drama = await api.createDrama({
        title: manualTitle.trim(),
        chinese_title: manualChineseTitle.trim(),
        genre,
        tone,
        format_type: formatType,
        target_episodes: targetEpisodes,
        setting_era: settingEra,
        logline: manualLogline.trim(),
        default_language: language,
      });
      onCreated(drama.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create drama.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8 pb-16">
      <div className="border-b border-white/[0.08] pb-5">
        <h1 className="font-editorial text-3xl font-semibold text-[#F5EFE6] sm:text-4xl">
          Create New Drama
        </h1>
        <p className="mt-2 text-sm text-[#A69A8D]">
          Generate a complete original Chinese drama concept—including characters, visual
          continuity notes, and opening episode outlines—or start manually.
        </p>

        <div className="mt-5 inline-flex border border-white/[0.1] bg-[#141111] p-1">
          <button
            type="button"
            onClick={() => {
              setMode("ai");
              setError(null);
            }}
            className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === "ai"
                ? "bg-[#991B1B] text-white"
                : "text-[#A69A8D] hover:text-[#F5EFE6]"
            }`}
          >
            AI Drama Generator
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("manual");
              setError(null);
            }}
            className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === "manual"
                ? "bg-[#991B1B] text-white"
                : "text-[#A69A8D] hover:text-[#F5EFE6]"
            }`}
          >
            Blank Project
          </button>
        </div>
      </div>

      {mode === "ai" && !storyConnected && (
        <div className="flex items-start gap-3 border border-[#D4A84F]/40 bg-[#1A1515] p-4 text-sm text-[#E9CD8C]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="font-medium text-[#F5EFE6]">AI Story API is not connected</div>
            <p className="mt-1 text-xs leading-relaxed text-[#DDD3C6]">
              No simulated results will be generated. Configure{" "}
              <code className="font-mono">GEMINI_API_KEY</code> in the host environment (Settings &gt;
              Secrets) to enable live story generation, or switch to{" "}
              <button
                type="button"
                onClick={() => setMode("manual")}
                className="underline text-[#E9CD8C]"
              >
                Blank Project
              </button>{" "}
              to build your drama manually.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-3 border border-[#DC2626]/50 bg-[#2A1010] p-4 text-sm text-[#FCA5A5]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-start gap-3 border border-[#D4A84F]/40 bg-[#1C1A12] p-4 text-sm text-[#E9CD8C]">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <form
        onSubmit={mode === "ai" ? handleGenerate : handleManualCreate}
        className="space-y-6 border border-white/[0.08] bg-[#141111] p-6 sm:p-8"
      >
        {/* Genre Grid */}
        <div className="space-y-2.5">
          <label className="block text-sm font-medium text-[#F5EFE6]">Genre</label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
            {DRAMA_GENRES.map((g) => {
              const selected = genre === g;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGenre(g)}
                  className={`px-3 py-2.5 text-left text-xs font-medium border transition-colors ${
                    selected
                      ? "border-[#D4A84F] bg-[#991B1B]/30 text-[#F5EFE6]"
                      : "border-white/[0.08] bg-[#0C0A0A] text-[#A69A8D] hover:border-white/[0.2] hover:text-[#F5EFE6]"
                  }`}
                >
                  {g}
                </button>
              );
            })}
          </div>
        </div>

        <div className="lattice-divider" />

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[#A69A8D]">Series Format</label>
            <select
              value={formatType}
              onChange={(e) =>
                setFormatType(e.target.value as "Short-Form Vertical" | "Television Series")
              }
              className="mt-1.5 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2.5 text-sm text-[#F5EFE6] focus:border-[#D4A84F] focus:outline-none"
            >
              <option value="Television Series">Television Series (16:9 widescreen)</option>
              <option value="Short-Form Vertical">Short-Form Vertical Drama (9:16 mobile)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A69A8D]">Script Language</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as "zh-CN" | "en-US" | "bilingual")}
              className="mt-1.5 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2.5 text-sm text-[#F5EFE6] focus:border-[#D4A84F] focus:outline-none"
            >
              <option value="bilingual">Bilingual (Mandarin + English)</option>
              <option value="en-US">English with Chinese names</option>
              <option value="zh-CN">Chinese Mandarin (Simplified)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A69A8D]">Tone & Atmosphere</label>
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              className="mt-1.5 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2.5 text-sm text-[#F5EFE6] focus:border-[#D4A84F] focus:outline-none"
            >
              {TONES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A69A8D]">
              Target Episode Count
            </label>
            <input
              type="number"
              min={1}
              max={60}
              value={targetEpisodes}
              onChange={(e) => setTargetEpisodes(Math.max(1, Math.min(60, Number(e.target.value) || 12)))}
              className="mt-1.5 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2.5 font-mono text-sm text-[#F5EFE6] tabular-nums focus:border-[#D4A84F] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#A69A8D]">
            Setting / Era (Optional)
          </label>
          <input
            type="text"
            value={settingEra}
            onChange={(e) => setSettingEra(e.target.value)}
            placeholder="e.g., Tang Dynasty Chang'an, Modern Shanghai Bund, Immortal Kunlun Sect..."
            className="mt-1.5 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2.5 text-sm text-[#F5EFE6] placeholder:text-[#6B6158] focus:border-[#D4A84F] focus:outline-none"
          />
        </div>

        {mode === "ai" ? (
          <div>
            <label className="block text-xs font-medium text-[#A69A8D]">
              Story Premise or Hook (Optional)
            </label>
            <textarea
              rows={4}
              value={premise}
              onChange={(e) => setPremise(e.target.value)}
              placeholder="Describe a character secret, betrayal, forbidden romance, or twist—or leave blank for an original pitch suited to the chosen genre."
              className="mt-1.5 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2.5 text-sm text-[#F5EFE6] placeholder:text-[#6B6158] focus:border-[#D4A84F] focus:outline-none"
            />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#A69A8D]">Drama Title *</label>
                <input
                  type="text"
                  required
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="e.g., Midnight Jade Chronicle"
                  className="mt-1.5 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2.5 text-sm text-[#F5EFE6] focus:border-[#D4A84F] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A69A8D]">Chinese Title</label>
                <input
                  type="text"
                  value={manualChineseTitle}
                  onChange={(e) => setManualChineseTitle(e.target.value)}
                  placeholder="e.g., 午夜玉记"
                  className="mt-1.5 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2.5 text-sm text-[#F5EFE6] focus:border-[#D4A84F] focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A69A8D]">Logline</label>
              <textarea
                rows={3}
                value={manualLogline}
                onChange={(e) => setManualLogline(e.target.value)}
                placeholder="One- or two-sentence summary of your series."
                className="mt-1.5 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2.5 text-sm text-[#F5EFE6] focus:border-[#D4A84F] focus:outline-none"
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 bg-[#B91C1C] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#DC2626] disabled:opacity-60 whitespace-nowrap"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {mode === "ai" ? "Generating Story Bible..." : "Saving Project..."}
              </>
            ) : mode === "ai" ? (
              "Generate Drama & Save"
            ) : (
              <>
                <PenLine className="h-4 w-4" />
                Create Blank Project
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
