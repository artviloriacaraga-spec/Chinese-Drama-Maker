import {
  AlertCircle,
  Check,
  Copy,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
  Upload,
  User,
  Volume2,
} from "lucide-react";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { api, readFileAsDataUrl } from "../lib/api";
import {
  CHARACTER_ROLES,
  VOICE_OPTIONS,
  type Character,
  type DramaSummary,
  type ProvidersResponse,
} from "../types/studio";

interface CharactersViewProps {
  dramas: DramaSummary[];
  activeDramaId: string | null;
  onSelectDrama: (id: string) => void;
  providers: ProvidersResponse | null;
  onDataChanged: () => void;
}

const EMPTY_FORM = {
  name: "",
  chinese_name: "",
  gender: "Female",
  age: "24",
  role: "Main Lead (Female)",
  personality: "",
  appearance: "",
  clothing: "",
  backstory: "",
  voice_name: "Kore" as Character["voice_name"],
  voice_language: "zh-CN" as Character["voice_language"],
  voice_style: "Poised, expressive drama performance",
  portrait_url: "",
  portrait_source: "none" as Character["portrait_source"],
  consistency_prompt: "",
};

export function CharactersView({
  dramas,
  activeDramaId,
  onSelectDrama,
  providers,
  onDataChanged,
}: CharactersViewProps) {
  const [characters, setCharacters] = useState<Character[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [auditioning, setAuditioning] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadCharacters = async (dramaId: string) => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.listCharacters(dramaId);
      setCharacters(list);
      if (list.length > 0 && !list.some((c) => c.id === selectedId)) {
        selectCharacter(list[0]);
      } else if (list.length === 0) {
        setSelectedId(null);
        setForm(EMPTY_FORM);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load characters.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeDramaId) {
      loadCharacters(activeDramaId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDramaId]);

  const selectCharacter = (char: Character) => {
    setSelectedId(char.id);
    setAiNotice(null);
    setError(null);
    setForm({
      name: char.name,
      chinese_name: char.chinese_name,
      gender: char.gender,
      age: char.age,
      role: char.role,
      personality: char.personality,
      appearance: char.appearance,
      clothing: char.clothing,
      backstory: char.backstory,
      voice_name: char.voice_name,
      voice_language: char.voice_language,
      voice_style: char.voice_style,
      portrait_url: char.portrait_url,
      portrait_source: char.portrait_source,
      consistency_prompt: char.consistency_prompt,
    });
  };

  const handleNew = () => {
    setSelectedId(null);
    setAiNotice(null);
    setError(null);
    setForm(EMPTY_FORM);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeDramaId) return;
    if (!form.name.trim()) {
      setError("Character name is required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (selectedId) {
        const updated = await api.updateCharacter(selectedId, form);
        setCharacters((prev) => prev.map((c) => (c.id === selectedId ? updated : c)));
        setForm((f) => ({ ...f, consistency_prompt: updated.consistency_prompt }));
      } else {
        const created = await api.createCharacter({
          ...form,
          drama_id: activeDramaId,
        });
        setCharacters((prev) => [...prev, created]);
        selectCharacter(created);
      }
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save character.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    try {
      await api.deleteCharacter(id);
      const remaining = characters.filter((c) => c.id !== id);
      setCharacters(remaining);
      if (selectedId === id) {
        if (remaining[0]) selectCharacter(remaining[0]);
        else handleNew();
      }
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete character.");
    }
  };

  const handlePortraitUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await api.uploadMedia(dataUrl, "image");
      setForm((prev) => ({
        ...prev,
        portrait_url: res.url,
        portrait_source: "uploaded",
      }));
      if (selectedId) {
        const updated = await api.updateCharacter(selectedId, {
          portrait_url: res.url,
          portrait_source: "uploaded",
        });
        setCharacters((prev) => prev.map((c) => (c.id === selectedId ? updated : c)));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Portrait upload failed.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleTryAiPortrait = async () => {
    setAiNotice(null);
    setError(null);
    try {
      await api.tryProviderEndpoint("image");
    } catch (err) {
      setAiNotice(
        err instanceof Error
          ? err.message
          : "AI Character Portrait generation is not connected yet."
      );
    }
  };

  const handleAuditionVoice = async () => {
    setAuditioning(true);
    setError(null);
    try {
      const sampleLine =
        form.voice_language === "zh-CN"
          ? `你好，我是${form.chinese_name || form.name || "主角"}。这段命运，才刚刚开始。`
          : `I am ${form.name || "the lead"}. This vow will not be broken before dawn.`;
      const res = await api.generateVoice({
        text: sampleLine,
        voice_name: form.voice_name,
        language: form.voice_language,
        style: form.voice_style,
      });
      const audio = new Audio(res.audio_url);
      await audio.play();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Voice preview failed.");
    } finally {
      setAuditioning(false);
    }
  };

  const copyPrompt = async (text: string, id: string) => {
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-3xl font-semibold text-[#F5EFE6] sm:text-4xl">
            Character Creator
          </h1>
          <p className="mt-1 text-sm text-[#A69A8D]">
            Define appearance, wardrobe, personality, and assigned voice for consistent drama
            production across every scene.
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
            onClick={handleNew}
            className="inline-flex items-center gap-1.5 bg-[#B91C1C] px-4 py-2 text-sm font-medium text-white hover:bg-[#DC2626] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add Character
          </button>
        </div>
      </div>

      {dramas.length === 0 ? (
        <div className="border border-white/[0.08] bg-[#141111] p-10 text-center text-sm text-[#A69A8D]">
          Create a drama project first before adding characters.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Cast list */}
          <div className="space-y-2 lg:col-span-4">
            <div className="text-xs font-medium text-[#877C72] tabular-nums">
              {characters.length} Cast Member{characters.length === 1 ? "" : "s"}
            </div>
            {loading ? (
              <div className="border border-white/[0.08] bg-[#141111] p-6 text-sm text-[#A69A8D]">
                Loading cast...
              </div>
            ) : characters.length === 0 ? (
              <div className="border border-white/[0.08] bg-[#141111] p-6 text-xs text-[#A69A8D]">
                No characters yet. Fill out the form to add your main lead, emperor, princess, or
                villain.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.07] border border-white/[0.08] bg-[#141111]">
                {characters.map((char) => {
                  const active = selectedId === char.id;
                  return (
                    <button
                      key={char.id}
                      onClick={() => selectCharacter(char)}
                      className={`flex w-full items-center gap-3 p-3.5 text-left transition-colors ${
                        active ? "bg-[#991B1B]/25" : "hover:bg-white/[0.03]"
                      }`}
                    >
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden border border-white/[0.08] bg-[#1A1515]">
                        {char.portrait_url ? (
                          <img
                            src={char.portrait_url}
                            alt={char.name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <User className="h-5 w-5 text-[#D4A84F]/70" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2">
                          <span className="truncate font-editorial text-lg font-semibold text-[#F5EFE6]">
                            {char.name}
                          </span>
                          {char.chinese_name && (
                            <span className="text-xs text-[#D4A84F]">{char.chinese_name}</span>
                          )}
                        </div>
                        <div className="truncate text-xs text-[#A69A8D]">
                          {char.role} · Voice: {char.voice_name} ({char.voice_language})
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Character Editor */}
          <form
            onSubmit={handleSave}
            className="space-y-6 border border-white/[0.08] bg-[#141111] p-6 lg:col-span-8"
          >
            <div className="flex flex-col gap-5 sm:flex-row">
              {/* Portrait slot */}
              <div className="w-full shrink-0 space-y-2.5 sm:w-44">
                <div className="relative aspect-[3/4] w-full overflow-hidden border border-white/[0.1] bg-[#0C0A0A]">
                  {form.portrait_url ? (
                    <img
                      src={form.portrait_url}
                      alt={form.name || "Character portrait"}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center">
                      <User className="h-8 w-8 text-[#D4A84F]/50" />
                      <div className="text-xs text-[#877C72]">No portrait uploaded</div>
                    </div>
                  )}
                </div>

                <label className="flex w-full cursor-pointer items-center justify-center gap-1.5 border border-white/[0.15] bg-[#1A1515] px-3 py-2 text-xs font-medium text-[#F5EFE6] hover:border-[#D4A84F]/60">
                  {uploading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  Upload Portrait
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={handlePortraitUpload}
                  />
                </label>

                <button
                  type="button"
                  onClick={handleTryAiPortrait}
                  className="flex w-full items-center justify-center gap-1.5 border border-[#D4A84F]/35 px-3 py-2 text-xs font-medium text-[#E9CD8C] hover:bg-[#D4A84F]/10"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  AI Portrait{" "}
                  {providers?.providers.image.connected ? "" : "(Unconnected)"}
                </button>
              </div>

              {/* Primary details */}
              <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#A69A8D]">
                    Character Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g., Lin Wei"
                    className="mt-1 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2 text-sm text-[#F5EFE6] focus:border-[#D4A84F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#A69A8D]">
                    Chinese Name
                  </label>
                  <input
                    type="text"
                    value={form.chinese_name}
                    onChange={(e) => setForm({ ...form, chinese_name: e.target.value })}
                    placeholder="e.g., 林微"
                    className="mt-1 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2 text-sm text-[#F5EFE6] focus:border-[#D4A84F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#A69A8D]">Role</label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    className="mt-1 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2 text-sm text-[#F5EFE6] focus:border-[#D4A84F] focus:outline-none"
                  >
                    {CHARACTER_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#A69A8D]">Gender</label>
                    <select
                      value={form.gender}
                      onChange={(e) => setForm({ ...form, gender: e.target.value })}
                      className="mt-1 w-full border border-white/[0.12] bg-[#0C0A0A] px-2.5 py-2 text-sm text-[#F5EFE6] focus:border-[#D4A84F] focus:outline-none"
                    >
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Non-binary">Non-binary</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#A69A8D]">Age</label>
                    <input
                      type="text"
                      value={form.age}
                      onChange={(e) => setForm({ ...form, age: e.target.value })}
                      className="mt-1 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2 font-mono text-sm text-[#F5EFE6] tabular-nums focus:border-[#D4A84F] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#A69A8D]">Personality</label>
                  <textarea
                    rows={2}
                    value={form.personality}
                    onChange={(e) => setForm({ ...form, personality: e.target.value })}
                    placeholder="Temperament, flaws, emotional core..."
                    className="mt-1 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2 text-sm text-[#F5EFE6] focus:border-[#D4A84F] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {aiNotice && (
              <div className="flex items-start gap-2.5 border border-[#D4A84F]/40 bg-[#1A1515] p-3 text-xs leading-relaxed text-[#E9CD8C]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{aiNotice}</span>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2.5 border border-[#DC2626]/50 bg-[#2A1010] p-3 text-xs text-[#FCA5A5]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#A69A8D]">Appearance</label>
                <textarea
                  rows={3}
                  value={form.appearance}
                  onChange={(e) => setForm({ ...form, appearance: e.target.value })}
                  placeholder="Facial features, eyes, hair, posture for consistent actor generation..."
                  className="mt-1 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2 text-sm text-[#F5EFE6] focus:border-[#D4A84F] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A69A8D]">
                  Clothing / Wardrobe
                </label>
                <textarea
                  rows={3}
                  value={form.clothing}
                  onChange={(e) => setForm({ ...form, clothing: e.target.value })}
                  placeholder="Hanfu colors, armor, embroidery, modern tailored suit, jade ornaments..."
                  className="mt-1 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2 text-sm text-[#F5EFE6] focus:border-[#D4A84F] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A69A8D]">Backstory</label>
              <textarea
                rows={2}
                value={form.backstory}
                onChange={(e) => setForm({ ...form, backstory: e.target.value })}
                placeholder="Origins, hidden motive, relationship to other characters..."
                className="mt-1 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2 text-sm text-[#F5EFE6] focus:border-[#D4A84F] focus:outline-none"
              />
            </div>

            <div className="lattice-divider" />

            {/* Voice Assignment */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[#F5EFE6]">Assigned AI Voice</span>
                <button
                  type="button"
                  disabled={auditioning}
                  onClick={handleAuditionVoice}
                  className="inline-flex items-center gap-1.5 border border-[#D4A84F]/40 px-3 py-1.5 text-xs font-medium text-[#E9CD8C] hover:bg-[#D4A84F]/10 disabled:opacity-60 whitespace-nowrap"
                >
                  {auditioning ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" />
                  )}
                  Preview Voice
                </button>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-[#A69A8D]">Voice Actor</label>
                  <select
                    value={form.voice_name}
                    onChange={(e) =>
                      setForm({ ...form, voice_name: e.target.value as Character["voice_name"] })
                    }
                    className="mt-1 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2 text-sm text-[#F5EFE6] focus:border-[#D4A84F] focus:outline-none"
                  >
                    {VOICE_OPTIONS.map((v) => (
                      <option key={v.name} value={v.name}>
                        {v.name} — {v.genderHint}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#A69A8D]">Language</label>
                  <select
                    value={form.voice_language}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        voice_language: e.target.value as Character["voice_language"],
                      })
                    }
                    className="mt-1 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2 text-sm text-[#F5EFE6] focus:border-[#D4A84F] focus:outline-none"
                  >
                    <option value="zh-CN">Chinese Mandarin (zh-CN)</option>
                    <option value="en-US">English (en-US)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#A69A8D]">
                    Acting Style
                  </label>
                  <input
                    type="text"
                    value={form.voice_style}
                    onChange={(e) => setForm({ ...form, voice_style: e.target.value })}
                    className="mt-1 w-full border border-white/[0.12] bg-[#0C0A0A] px-3 py-2 text-sm text-[#F5EFE6] focus:border-[#D4A84F] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {form.consistency_prompt && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[#A69A8D]">
                    Cross-Scene Actor Consistency Prompt
                  </label>
                  <button
                    type="button"
                    onClick={() => copyPrompt(form.consistency_prompt, selectedId || "new")}
                    className="inline-flex items-center gap-1 text-xs text-[#E9CD8C] hover:text-[#F5EFE6]"
                  >
                    {copiedId === (selectedId || "new") ? (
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
                <textarea
                  rows={2}
                  value={form.consistency_prompt}
                  onChange={(e) => setForm({ ...form, consistency_prompt: e.target.value })}
                  className="w-full border border-white/[0.1] bg-[#0C0A0A] px-3 py-2 font-mono text-xs text-[#DDD3C6] focus:border-[#D4A84F] focus:outline-none"
                />
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              {selectedId ? (
                <button
                  type="button"
                  onClick={() => handleDelete(selectedId)}
                  className="inline-flex items-center gap-1.5 border border-white/[0.12] px-3.5 py-2 text-xs font-medium text-[#FCA5A5] hover:border-[#DC2626]/60 hover:bg-[#2A1010]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              ) : (
                <span />
              )}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 bg-[#B91C1C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#DC2626] disabled:opacity-60 whitespace-nowrap"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {selectedId ? "Save Changes" : "Create Character"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
