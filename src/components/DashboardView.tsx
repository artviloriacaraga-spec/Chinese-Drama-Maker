import { ArrowRight, BookOpen, Film, Mic, Plus, Users } from "lucide-react";
import {
  STATIC_MEDIA_ASSETS,
  type DramaGenre,
  type DramaSummary,
  type ProvidersResponse,
  type StudioView,
} from "../types/studio";

interface DashboardViewProps {
  dramas: DramaSummary[];
  providers: ProvidersResponse | null;
  onNavigate: (view: StudioView) => void;
  onOpenDrama: (dramaId: string, targetView?: StudioView) => void;
  onQuickCreateGenre: (genre: DramaGenre) => void;
}

const FEATURED_GENRES: Array<{
  genre: DramaGenre;
  image: string;
  era: string;
  description: string;
}> = [
  {
    genre: "Palace Intrigue",
    image: STATIC_MEDIA_ASSETS.palaceLanterns,
    era: "Imperial Court",
    description: "Silk corridors, whispered alliances, poisoned tea, and high-stakes throne battles.",
  },
  {
    genre: "Wuxia",
    image: STATIC_MEDIA_ASSETS.wuxiaBamboo,
    era: "Jianghu Martial World",
    description: "Misty bamboo duels, sworn honor, hidden manuals, and wandering swordsmen.",
  },
  {
    genre: "Xianxia",
    image: STATIC_MEDIA_ASSETS.xianxiaCloud,
    era: "Celestial Realms",
    description: "Immortal sects above the clouds, forbidden tribulations, and three-lifetime oaths.",
  },
  {
    genre: "CEO Romance",
    image: STATIC_MEDIA_ASSETS.modernCeo,
    era: "Modern Shanghai",
    description: "Penthouse rivalries, contract marriages, sharp banter, and slow-burn devotion.",
  },
];

export function DashboardView({
  dramas,
  providers,
  onNavigate,
  onOpenDrama,
  onQuickCreateGenre,
}: DashboardViewProps) {
  const recentDramas = dramas.slice(0, 4);
  const totalEpisodes = dramas.reduce((sum, d) => sum + (d.episode_count || 0), 0);
  const totalCharacters = dramas.reduce((sum, d) => sum + (d.character_count || 0), 0);
  const totalScenes = dramas.reduce((sum, d) => sum + (d.scene_count || 0), 0);

  return (
    <div className="space-y-12 pb-16">
      {/* Cinematic Hero */}
      <section className="relative overflow-hidden border border-[#D4A84F]/20 bg-[#141111]">
        <div className="relative aspect-[16/9] min-h-[340px] max-h-[460px] w-full">
          <img
            src={STATIC_MEDIA_ASSETS.heroPalace}
            alt="Imperial Chinese palace courtyard illuminated by glowing vermilion lanterns at twilight"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#0C0A0A]/92 via-[#0C0A0A]/68 to-transparent"
            aria-hidden="true"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#0C0A0A]/85 via-transparent to-transparent"
            aria-hidden="true"
          />

          <div className="absolute inset-0 flex flex-col justify-end p-6 sm:p-10 lg:max-w-2xl">
            <div className="text-xs font-medium tracking-wider text-[#E9CD8C]">
              Original Series & Short-Form Vertical Drama Workspace
            </div>
            <h1 className="mt-2 font-editorial text-4xl font-semibold leading-[1.08] tracking-tight text-[#F5EFE6] sm:text-5xl">
              Direct Your Own Chinese Drama From Script to Screen
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#DDD3C6] sm:text-base">
              Write original storylines, design consistent casts, synthesize Mandarin and English
              voices, arrange cinematic scenes, and export complete episode previews from a single
              SQLite-backed studio.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                onClick={() => onNavigate("generator")}
                className="inline-flex items-center gap-2 bg-[#B91C1C] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#DC2626] whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                Create New Drama
              </button>
              <button
                onClick={() => onNavigate("projects")}
                className="inline-flex items-center gap-2 border border-[#D4A84F]/40 bg-[#0C0A0A]/60 px-5 py-2.5 text-sm font-medium text-[#F5EFE6] transition-colors hover:border-[#D4A84F] hover:bg-[#1A1515] whitespace-nowrap shrink-0"
              >
                Open My Projects
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Studio Metrics Row */}
      <section className="grid grid-cols-2 border border-white/[0.08] bg-[#141111] lg:grid-cols-4">
        {[
          { label: "Saved Dramas", value: dramas.length, sub: "Stored in SQLite" },
          { label: "Characters", value: totalCharacters, sub: "Consistent voice & look" },
          { label: "Episodes", value: totalEpisodes, sub: `${totalScenes} total scenes` },
          {
            label: "Voiced Lines",
            value: providers?.database.voiced_lines ?? 0,
            sub: providers?.providers.voice.connected
              ? "Voice AI connected"
              : "Voice AI offline",
          },
        ].map((item, idx) => (
          <div
            key={item.label}
            className={`px-6 py-5 ${
              idx !== 0 ? "border-t border-white/[0.07] lg:border-t-0 lg:border-l" : ""
            } ${idx === 2 ? "border-t border-white/[0.07] lg:border-t-0" : ""} ${
              idx % 2 === 1 ? "border-l border-white/[0.07]" : ""
            }`}
          >
            <div className="text-xs font-medium text-[#A69A8D]">{item.label}</div>
            <div className="mt-1.5 font-mono text-2xl font-medium text-[#F5EFE6] tabular-nums">
              {item.value}
            </div>
            <div className="mt-1 text-xs text-[#877C72]">{item.sub}</div>
          </div>
        ))}
      </section>

      {/* Featured Genre Worlds */}
      <section className="space-y-5">
        <div className="flex items-end justify-between gap-4 border-b border-white/[0.08] pb-3">
          <div>
            <h2 className="font-editorial text-2xl font-semibold text-[#F5EFE6] sm:text-3xl">
              Start by Genre
            </h2>
            <p className="mt-1 text-sm text-[#A69A8D]">
              Choose a dramatic world to launch directly into the AI story generator.
            </p>
          </div>
          <button
            onClick={() => onNavigate("generator")}
            className="text-sm font-medium text-[#E9CD8C] hover:text-[#F5EFE6] transition-colors whitespace-nowrap shrink-0"
          >
            View all 11 genres
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURED_GENRES.map((item) => (
            <button
              key={item.genre}
              onClick={() => onQuickCreateGenre(item.genre)}
              className="group flex flex-col overflow-hidden border border-white/[0.08] bg-[#141111] text-left transition-colors hover:border-[#D4A84F]/45"
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#1A1515]">
                <img
                  src={item.image}
                  alt={item.genre}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#141111] via-transparent to-transparent" />
              </div>
              <div className="flex flex-1 flex-col p-4">
                <div className="text-xs text-[#D4A84F]">{item.era}</div>
                <div className="mt-1 font-editorial text-xl font-semibold text-[#F5EFE6]">
                  {item.genre}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#A69A8D]">
                  {item.description}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Active Projects & Quick Pipeline */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="flex items-end justify-between border-b border-white/[0.08] pb-3">
            <h2 className="font-editorial text-2xl font-semibold text-[#F5EFE6]">
              Recent Projects
            </h2>
            <button
              onClick={() => onNavigate("projects")}
              className="text-sm text-[#E9CD8C] hover:text-[#F5EFE6] whitespace-nowrap"
            >
              Manage all
            </button>
          </div>

          {recentDramas.length === 0 ? (
            <div className="border border-white/[0.08] bg-[#141111] p-8 text-center">
              <p className="text-sm text-[#A69A8D]">
                You have not created a drama project yet.
              </p>
              <button
                onClick={() => onNavigate("generator")}
                className="mt-4 bg-[#B91C1C] px-4 py-2 text-sm font-medium text-white hover:bg-[#DC2626]"
              >
                Generate Your First Drama
              </button>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.07] border border-white/[0.08] bg-[#141111]">
              {recentDramas.map((drama) => (
                <div
                  key={drama.id}
                  className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between hover:bg-white/[0.02] transition-colors"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="h-16 w-24 shrink-0 overflow-hidden bg-[#1A1515]">
                      {drama.cover_image ? (
                        <img
                          src={drama.cover_image}
                          alt={drama.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center font-editorial text-lg text-[#D4A84F]">
                          剧
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <h3 className="truncate font-editorial text-xl font-semibold text-[#F5EFE6]">
                          {drama.title}
                        </h3>
                        {drama.chinese_title && (
                          <span className="text-xs text-[#D4A84F]">{drama.chinese_title}</span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#A69A8D]">
                        <span>{drama.genre}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{drama.character_count ?? 0} cast</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{drama.episode_count ?? 0} episodes</span>
                        <span aria-hidden="true">·</span>
                        <span>{drama.status}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => onOpenDrama(drama.id, "episodes")}
                      className="border border-white/[0.14] px-3.5 py-2 text-xs font-medium text-[#F5EFE6] hover:border-[#D4A84F]/60 hover:bg-white/[0.04] whitespace-nowrap"
                    >
                      Edit Scripts
                    </button>
                    <button
                      onClick={() => onOpenDrama(drama.id, "video")}
                      className="bg-[#991B1B] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#B91C1C] whitespace-nowrap"
                    >
                      Open Editor
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Honest Production Workflow Panel */}
        <div className="space-y-4">
          <div className="border-b border-white/[0.08] pb-3">
            <h2 className="font-editorial text-2xl font-semibold text-[#F5EFE6]">
              Production Pipeline
            </h2>
          </div>
          <div className="divide-y divide-white/[0.07] border border-white/[0.08] bg-[#141111]">
            {[
              {
                icon: Users,
                label: "Character Bible",
                action: "Manage Cast",
                view: "characters" as StudioView,
                state: "Local SQLite + Upload",
              },
              {
                icon: BookOpen,
                label: "Story & Episodes",
                action: "Open Scripts",
                view: "episodes" as StudioView,
                state: providers?.providers.story.connected ? "AI Connected" : "API Not Connected",
              },
              {
                icon: Mic,
                label: "Mandarin & English Voices",
                action: "Voice Studio",
                view: "voices" as StudioView,
                state: providers?.providers.voice.connected ? "AI Connected" : "API Not Connected",
              },
              {
                icon: Film,
                label: "Scene & Video Editor",
                action: "Edit & Export",
                view: "video" as StudioView,
                state: "WebM Export Ready",
              },
            ].map(({ icon: Icon, label, action, view, state }) => (
              <div key={label} className="flex items-center justify-between gap-3 p-4">
                <div className="flex items-center gap-3 min-w-0">
                  <Icon className="h-4 w-4 shrink-0 text-[#D4A84F]" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#F5EFE6]">{label}</div>
                    <div className="text-xs text-[#877C72]">{state}</div>
                  </div>
                </div>
                <button
                  onClick={() => onNavigate(view)}
                  className="text-xs font-medium text-[#E9CD8C] hover:text-[#F5EFE6] whitespace-nowrap shrink-0"
                >
                  {action}
                </button>
              </div>
            ))}
          </div>
          <p className="text-xs leading-relaxed text-[#877C72]">
            Paid AI image, music, and video APIs are intentionally disconnected on the free starter
            setup and never return simulated outputs. Check{" "}
            <button
              onClick={() => onNavigate("settings")}
              className="text-[#E9CD8C] underline underline-offset-2 hover:text-[#F5EFE6]"
            >
              Settings
            </button>{" "}
            to view live connection status.
          </p>
        </div>
      </section>
    </div>
  );
}
