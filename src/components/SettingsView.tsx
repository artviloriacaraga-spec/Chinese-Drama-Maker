import { CheckCircle2, Database, Save, XCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api } from "../lib/api";
import { MUSIC_PRESETS, type ProvidersResponse, type StudioSettings } from "../types/studio";

interface SettingsViewProps {
  settings: StudioSettings;
  providers: ProvidersResponse | null;
  onSettingsSaved: (next: StudioSettings) => void;
}

export function SettingsView({
  settings,
  providers,
  onSettingsSaved,
}: SettingsViewProps) {
  const [form, setForm] = useState<StudioSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    setError(null);
    try {
      const updated = await api.updateSettings(form);
      onSettingsSaved(updated);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2400);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save settings.");
    } finally {
      setSaving(false);
    }
  };

  const providerList = providers ? Object.values(providers.providers) : [];

  return (
    <div className="mx-auto max-w-4xl space-y-8 pb-16">
      <div className="border-b border-white/[0.08] pb-5">
        <h1 className="font-editorial text-3xl font-semibold text-[#F5EFE6] sm:text-4xl">
          Studio Settings
        </h1>
        <p className="mt-1 text-sm text-[#A69A8D]">
          Manage production defaults, subtitle styling, export preferences, and inspect live AI
          service connections.
        </p>
      </div>

      {/* Provider Connection Matrix (Read-only, zero API key input fields) */}
      <section className="space-y-3">
        <h2 className="font-editorial text-2xl font-semibold text-[#F5EFE6]">
          AI Provider Connections
        </h2>
        <div className="divide-y divide-white/[0.07] border border-white/[0.08] bg-[#141111]">
          {providerList.map((p) => (
            <div
              key={p.id}
              className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-[#F5EFE6]">{p.name}</span>
                  <span className="text-xs text-[#877C72]">· {p.provider}</span>
                </div>
                <p className="max-w-2xl text-xs leading-relaxed text-[#A69A8D]">{p.reason}</p>
                <div className="text-xs text-[#877C72]">{p.tier}</div>
              </div>
              <div
                className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  p.connected ? "text-[#E9CD8C]" : "text-[#A69A8D]"
                }`}
              >
                {p.connected ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-[#D4A84F]" />
                    Connected
                  </>
                ) : (
                  <>
                    <XCircle className="h-4 w-4 text-[#877C72]" />
                    Not connected
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
        <p className="text-xs leading-relaxed text-[#877C72]">
          API credentials are managed strictly on the server via environment configuration (for
          example, <code className="font-mono">GEMINI_API_KEY</code> in Settings &gt; Secrets) and
          are never stored in browser code or SQLite.
        </p>
      </section>

      {/* Studio Defaults Form */}
      <form
        onSubmit={handleSave}
        className="space-y-5 border border-white/[0.08] bg-[#141111] p-6"
      >
        <h2 className="font-editorial text-2xl font-semibold text-[#F5EFE6]">
          Default Production Preferences
        </h2>

        {error && (
          <div className="border border-[#DC2626]/50 bg-[#2A1010] p-3 text-xs text-[#FCA5A5]">
            {error}
          </div>
        )}
        {savedNotice && (
          <div className="border border-[#D4A84F]/40 bg-[#1B1811] p-3 text-xs text-[#E9CD8C]">
            Studio defaults saved to SQLite.
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label className="block text-xs text-[#A69A8D]">Default Script Language</label>
            <select
              value={form.default_language}
              onChange={(e) =>
                setForm({
                  ...form,
                  default_language: e.target.value as StudioSettings["default_language"],
                })
              }
              className="mt-1.5 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2 text-sm text-[#F5EFE6]"
            >
              <option value="bilingual">Bilingual (Mandarin + English)</option>
              <option value="zh-CN">Chinese Mandarin</option>
              <option value="en-US">English</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#A69A8D]">Default Format</label>
            <select
              value={form.default_format}
              onChange={(e) =>
                setForm({
                  ...form,
                  default_format: e.target.value as StudioSettings["default_format"],
                })
              }
              className="mt-1.5 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2 text-sm text-[#F5EFE6]"
            >
              <option value="Television Series">Television Series</option>
              <option value="Short-Form Vertical">Short-Form Vertical</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#A69A8D]">Subtitle Style</label>
            <select
              value={form.subtitle_style}
              onChange={(e) =>
                setForm({
                  ...form,
                  subtitle_style: e.target.value as StudioSettings["subtitle_style"],
                })
              }
              className="mt-1.5 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2 text-sm text-[#F5EFE6]"
            >
              <option value="classic-gold">Classic Imperial Gold</option>
              <option value="cinema-white">Cinema White</option>
              <option value="lacquer-box">Dark Lacquer Box</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#A69A8D]">WebM Export Resolution</label>
            <select
              value={form.export_resolution}
              onChange={(e) =>
                setForm({
                  ...form,
                  export_resolution: e.target.value as StudioSettings["export_resolution"],
                })
              }
              className="mt-1.5 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2 text-sm text-[#F5EFE6]"
            >
              <option value="720p">720p (Faster export)</option>
              <option value="1080p">1080p (High definition)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-[#A69A8D]">Default Ambient Music Preset</label>
            <select
              value={form.preferred_music_preset}
              onChange={(e) =>
                setForm({ ...form, preferred_music_preset: e.target.value })
              }
              className="mt-1.5 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2 text-sm text-[#F5EFE6]"
            >
              {MUSIC_PRESETS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} — {m.description}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 bg-[#B91C1C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#DC2626] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            Save Defaults
          </button>
        </div>
      </form>

      {/* Local SQLite Storage Overview */}
      {providers && (
        <section className="border border-white/[0.08] bg-[#141111] p-6">
          <div className="flex items-center gap-2 text-sm font-medium text-[#F5EFE6]">
            <Database className="h-4 w-4 text-[#D4A84F]" />
            Local Database Summary
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
            <div>
              <div className="text-[#877C72]">Engine</div>
              <div className="mt-0.5 text-[#F5EFE6]">SQLite (WAL)</div>
            </div>
            <div>
              <div className="text-[#877C72]">Size</div>
              <div className="mt-0.5 font-mono text-[#F5EFE6] tabular-nums">
                {(providers.database.size_bytes / 1024).toFixed(1)} KB
              </div>
            </div>
            <div>
              <div className="text-[#877C72]">Records</div>
              <div className="mt-0.5 font-mono text-[#F5EFE6] tabular-nums">
                {providers.database.dramas} dramas · {providers.database.episodes} eps
              </div>
            </div>
            <div>
              <div className="text-[#877C72]">Audio</div>
              <div className="mt-0.5 font-mono text-[#F5EFE6] tabular-nums">
                {providers.database.voiced_lines} voiced lines
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
