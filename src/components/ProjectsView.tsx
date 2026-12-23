import { Download, FolderOpen, Plus, Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { api } from "../lib/api";
import { DRAMA_GENRES, type DramaSummary, type StudioView } from "../types/studio";

interface ProjectsViewProps {
  dramas: DramaSummary[];
  activeDramaId: string | null;
  onOpenDrama: (dramaId: string, view?: StudioView) => void;
  onCreateNew: () => void;
  onRefresh: () => void;
}

export function ProjectsView({
  dramas,
  activeDramaId,
  onOpenDrama,
  onCreateNew,
  onRefresh,
}: ProjectsViewProps) {
  const [search, setSearch] = useState("");
  const [genreFilter, setGenreFilter] = useState("All");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return dramas.filter((d) => {
      const matchesGenre = genreFilter === "All" || d.genre === genreFilter;
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        d.title.toLowerCase().includes(q) ||
        d.chinese_title.toLowerCase().includes(q) ||
        d.genre.toLowerCase().includes(q) ||
        d.logline.toLowerCase().includes(q);
      return matchesGenre && matchesSearch;
    });
  }, [dramas, genreFilter, search]);

  const handleDelete = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      await api.deleteDrama(id);
      setConfirmDeleteId(null);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete project.");
    } finally {
      setBusyId(null);
    }
  };

  const handleExportBible = async (id: string, title: string) => {
    try {
      const full = await api.getDrama(id);
      const blob = new Blob([JSON.stringify(full, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-bible.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not export project JSON.");
    }
  };

  return (
    <div className="space-y-7 pb-16">
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-3xl font-semibold text-[#F5EFE6] sm:text-4xl">
            My Projects
          </h1>
          <p className="mt-1 text-sm text-[#A69A8D]">
            Every drama, character profile, script, dialogue track, and scene edit is saved locally
            in SQLite.
          </p>
        </div>
        <button
          onClick={onCreateNew}
          className="inline-flex items-center gap-2 bg-[#B91C1C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#DC2626] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          New Drama
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#877C72]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, Chinese title, or synopsis..."
            className="w-full border border-white/[0.12] bg-[#141111] py-2.5 pl-9 pr-3 text-sm text-[#F5EFE6] placeholder:text-[#6B6158] focus:border-[#D4A84F] focus:outline-none"
          />
        </div>
        <select
          value={genreFilter}
          onChange={(e) => setGenreFilter(e.target.value)}
          className="border border-white/[0.12] bg-[#141111] px-3 py-2.5 text-sm text-[#F5EFE6] focus:border-[#D4A84F] focus:outline-none sm:w-56"
        >
          <option value="All">All Genres</option>
          {DRAMA_GENRES.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="border border-[#DC2626]/50 bg-[#2A1010] p-3 text-sm text-[#FCA5A5]">
          {error}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="border border-white/[0.08] bg-[#141111] p-12 text-center">
          <FolderOpen className="mx-auto h-8 w-8 text-[#877C72]" />
          <p className="mt-3 text-sm text-[#A69A8D]">
            {dramas.length === 0
              ? "No saved dramas yet. Create your first Chinese drama to begin."
              : "No projects match your current search or genre filter."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((drama) => {
            const isActive = drama.id === activeDramaId;
            return (
              <div
                key={drama.id}
                className={`flex flex-col overflow-hidden border bg-[#141111] ${
                  isActive ? "border-[#D4A84F]/60" : "border-white/[0.08]"
                }`}
              >
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#1A1515]">
                  {drama.cover_image ? (
                    <img
                      src={drama.cover_image}
                      alt={drama.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center font-editorial text-4xl text-[#D4A84F]/50">
                      剧
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#141111] via-transparent to-transparent" />
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="text-xs text-[#D4A84F]">
                    {drama.genre} · {drama.format_type}
                  </div>
                  <h2 className="mt-1 font-editorial text-2xl font-semibold text-[#F5EFE6]">
                    {drama.title}
                  </h2>
                  {drama.chinese_title && (
                    <div className="text-xs text-[#A69A8D]">{drama.chinese_title}</div>
                  )}
                  <p className="mt-2.5 line-clamp-3 text-xs leading-relaxed text-[#A69A8D]">
                    {drama.logline || drama.synopsis || "No logline added yet."}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-x-2 border-t border-white/[0.06] pt-3 text-xs text-[#877C72] tabular-nums">
                    <span>{drama.character_count ?? 0} characters</span>
                    <span aria-hidden="true">·</span>
                    <span>{drama.episode_count ?? 0} episodes</span>
                    <span aria-hidden="true">·</span>
                    <span>{drama.scene_count ?? 0} scenes</span>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 pt-1">
                    <button
                      onClick={() => onOpenDrama(drama.id, "episodes")}
                      className="flex-1 bg-[#991B1B] px-3 py-2 text-xs font-medium text-white hover:bg-[#B91C1C] whitespace-nowrap"
                    >
                      Continue Editing
                    </button>
                    <button
                      onClick={() => onOpenDrama(drama.id, "characters")}
                      className="border border-white/[0.12] px-3 py-2 text-xs font-medium text-[#DDD3C6] hover:border-[#D4A84F]/50 whitespace-nowrap"
                    >
                      Cast
                    </button>
                    <button
                      onClick={() => handleExportBible(drama.id, drama.title)}
                      title="Export drama bible JSON"
                      className="border border-white/[0.12] p-2 text-[#A69A8D] hover:text-[#F5EFE6]"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    {confirmDeleteId === drama.id ? (
                      <button
                        disabled={busyId === drama.id}
                        onClick={() => handleDelete(drama.id)}
                        className="bg-[#DC2626] px-2.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
                      >
                        Confirm
                      </button>
                    ) : (
                      <button
                        onClick={() => setConfirmDeleteId(drama.id)}
                        title="Delete project"
                        className="border border-white/[0.12] p-2 text-[#A69A8D] hover:border-[#DC2626]/60 hover:text-[#FCA5A5]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
