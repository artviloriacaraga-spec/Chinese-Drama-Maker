import { AlertCircle, Download, Loader2, Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import {
  VOICE_OPTIONS,
  type DramaDetail,
  type DramaSummary,
  type ProvidersResponse,
} from "../types/studio";

interface VoiceLabViewProps {
  dramas: DramaSummary[];
  activeDramaId: string | null;
  onSelectDrama: (id: string) => void;
  providers: ProvidersResponse | null;
  onDataChanged: () => void;
}

export function VoiceLabView({
  dramas,
  activeDramaId,
  onSelectDrama,
  providers,
  onDataChanged,
}: VoiceLabViewProps) {
  const [drama, setDrama] = useState<DramaDetail | null>(null);
  const [voiceName, setVoiceName] = useState<"Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr">("Kore");
  const [language, setLanguage] = useState<"zh-CN" | "en-US">("zh-CN");
  const [style, setStyle] = useState("Composed, emotional Chinese drama delivery");
  const [testText, setTestText] = useState("风起之时，所有的誓言都将被重新书写。");
  const [generating, setGenerating] = useState(false);
  const [busyLineId, setBusyLineId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadDrama = async (id: string) => {
    try {
      const detail = await api.getDrama(id);
      setDrama(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load drama dialogue.");
    }
  };

  useEffect(() => {
    if (activeDramaId) loadDrama(activeDramaId);
  }, [activeDramaId]);

  const handleSynthesizeCustom = async () => {
    if (!testText.trim()) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await api.generateVoice({
        text: testText.trim(),
        voice_name: voiceName,
        language,
        style,
      });
      setPreviewUrl(res.audio_url);
      const audio = new Audio(res.audio_url);
      await audio.play().catch(() => {});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Voice synthesis failed.");
    } finally {
      setGenerating(false);
    }
  };

  const handleSynthesizeLine = async (
    dialogueId: string,
    speaker: string,
    charId: string | null,
    text: string,
    lang: "zh-CN" | "en-US",
    emotion: string
  ) => {
    setBusyLineId(dialogueId);
    setError(null);
    try {
      const char = drama?.characters.find(
        (c) => c.id === charId || c.name.toLowerCase() === speaker.toLowerCase()
      );
      const res = await api.generateVoice({
        text,
        voice_name: char?.voice_name || voiceName,
        language: lang,
        style: `${char?.voice_style || style}. Emotion: ${emotion}`,
        dialogue_id: dialogueId,
      });
      if (drama) await loadDrama(drama.id);
      const audio = new Audio(res.audio_url);
      await audio.play().catch(() => {});
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate line audio.");
    } finally {
      setBusyLineId(null);
    }
  };

  const voiceConnected = Boolean(providers?.providers.voice.connected);

  const allLines =
    drama?.episodes.flatMap((ep) =>
      ep.scenes.flatMap((sc) =>
        sc.dialogues.map((dlg) => ({
          episodeNum: ep.episode_number,
          sceneTitle: sc.title,
          dlg,
        }))
      )
    ) || [];

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-3xl font-semibold text-[#F5EFE6] sm:text-4xl">
            AI Voice Studio
          </h1>
          <p className="mt-1 text-sm text-[#A69A8D]">
            Assign distinct voices to every character and generate real Mandarin (zh-CN) or English
            (en-US) WAV dialogue recordings.
          </p>
        </div>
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
      </div>

      {!voiceConnected && (
        <div className="flex items-start gap-3 border border-[#D4A84F]/40 bg-[#1A1515] p-4 text-sm text-[#E9CD8C]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            AI Voice API is not connected. Configure <code className="font-mono">GEMINI_API_KEY</code>{" "}
            in Settings &gt; Secrets on the host platform to synthesize live Mandarin and English audio.
          </span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2.5 border border-[#DC2626]/50 bg-[#2A1010] p-3 text-sm text-[#FCA5A5]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Custom Narration / Dialogue Booth */}
      <section className="space-y-4 border border-white/[0.08] bg-[#141111] p-6">
        <h2 className="font-editorial text-2xl font-semibold text-[#F5EFE6]">
          Narration & Voice Test Booth
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs text-[#A69A8D]">Voice Persona</label>
            <select
              value={voiceName}
              onChange={(e) =>
                setVoiceName(e.target.value as "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr")
              }
              className="mt-1 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2 text-sm text-[#F5EFE6]"
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.name} value={v.name}>
                  {v.name} ({v.genderHint}) — {v.profile}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#A69A8D]">Language</label>
            <select
              value={language}
              onChange={(e) => {
                const next = e.target.value as "zh-CN" | "en-US";
                setLanguage(next);
                setTestText(
                  next === "zh-CN"
                    ? "风起之时，所有的誓言都将被重新书写。"
                    : "When the lanterns go dark, every vow inside these walls will be tested."
                );
              }}
              className="mt-1 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2 text-sm text-[#F5EFE6]"
            >
              <option value="zh-CN">Chinese Mandarin (zh-CN)</option>
              <option value="en-US">English (en-US)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#A69A8D]">Acting Direction</label>
            <input
              type="text"
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              className="mt-1 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2 text-sm text-[#F5EFE6]"
            />
          </div>
        </div>
        <textarea
          rows={3}
          value={testText}
          onChange={(e) => setTestText(e.target.value)}
          className="w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2.5 text-sm text-[#F5EFE6]"
        />
        <div className="flex flex-wrap items-center gap-3">
          <button
            disabled={generating || !voiceConnected}
            onClick={handleSynthesizeCustom}
            className="inline-flex items-center gap-2 bg-[#B91C1C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#DC2626] disabled:opacity-50"
          >
            {generating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
            Generate Voice WAV
          </button>
          {previewUrl && (
            <>
              <audio controls src={previewUrl} className="h-9 flex-1 min-w-[220px]" />
              <a
                href={previewUrl}
                download={`voice-${voiceName}-${language}.wav`}
                className="inline-flex items-center gap-1.5 border border-[#D4A84F]/40 px-3 py-2 text-xs font-medium text-[#E9CD8C] hover:bg-[#D4A84F]/10"
              >
                <Download className="h-3.5 w-3.5" />
                Download WAV
              </a>
            </>
          )}
        </div>
      </section>

      {/* Drama Dialogue Cue Sheet */}
      <section className="space-y-3">
        <h2 className="font-editorial text-2xl font-semibold text-[#F5EFE6]">
          Episode Dialogue Cue Sheet
        </h2>
        {allLines.length === 0 ? (
          <div className="border border-white/[0.08] bg-[#141111] p-8 text-center text-sm text-[#A69A8D]">
            No dialogue lines found for the selected drama. Add scenes in Episodes & Scripts.
          </div>
        ) : (
          <div className="overflow-x-auto border border-white/[0.08] bg-[#141111]">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-white/[0.08] text-xs font-medium text-[#A69A8D]">
                <tr>
                  <th className="px-4 py-3">Ep / Scene</th>
                  <th className="px-4 py-3">Character</th>
                  <th className="px-4 py-3">Line</th>
                  <th className="px-4 py-3">Lang</th>
                  <th className="px-4 py-3 text-right">Audio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {allLines.map(({ episodeNum, sceneTitle, dlg }) => (
                  <tr key={dlg.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3 text-xs text-[#877C72] whitespace-nowrap tabular-nums">
                      Ep {episodeNum} · {sceneTitle}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#E9CD8C] whitespace-nowrap">
                      {dlg.speaker_name}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#DDD3C6]">
                      <div>{dlg.text}</div>
                      {dlg.translation_note && (
                        <div className="mt-0.5 text-[#877C72]">{dlg.translation_note}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#A69A8D] whitespace-nowrap">
                      {dlg.language}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {dlg.audio_path && (
                          <audio controls src={dlg.audio_path} className="h-7 w-40" />
                        )}
                        <button
                          disabled={busyLineId === dlg.id || !voiceConnected}
                          onClick={() =>
                            handleSynthesizeLine(
                              dlg.id,
                              dlg.speaker_name,
                              dlg.character_id,
                              dlg.text,
                              dlg.language,
                              dlg.emotion
                            )
                          }
                          className="border border-[#D4A84F]/40 px-2.5 py-1.5 text-xs font-medium text-[#E9CD8C] hover:bg-[#D4A84F]/10 disabled:opacity-50"
                        >
                          {busyLineId === dlg.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : dlg.audio_path ? (
                            "Regenerate"
                          ) : (
                            "Synthesize"
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
