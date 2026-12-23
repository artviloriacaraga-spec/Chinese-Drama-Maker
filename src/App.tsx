import { Menu, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { CharactersView } from "./components/CharactersView";
import { DashboardView } from "./components/DashboardView";
import { DramaGeneratorView } from "./components/DramaGeneratorView";
import { EpisodesView } from "./components/EpisodesView";
import { ProjectsView } from "./components/ProjectsView";
import { SettingsView } from "./components/SettingsView";
import { Sidebar } from "./components/Sidebar";
import { VideoStudioView } from "./components/VideoStudioView";
import { VoiceLabView } from "./components/VoiceLabView";
import { api } from "./lib/api";
import type {
  DramaGenre,
  DramaSummary,
  ProvidersResponse,
  StudioSettings,
  StudioView,
} from "./types/studio";

const VIEW_TITLES: Record<StudioView, string> = {
  dashboard: "Dashboard",
  generator: "Create New Drama",
  projects: "My Projects",
  characters: "Characters",
  episodes: "Episodes & Scripts",
  voices: "Voice Studio",
  video: "Scene & Video Editor",
  settings: "Settings",
};

const DEFAULT_SETTINGS: StudioSettings = {
  default_language: "bilingual",
  default_format: "Television Series",
  default_aspect_ratio: "16:9",
  subtitle_style: "classic-gold",
  export_resolution: "720p",
  preferred_music_preset: "guzheng_mist",
};

export default function App() {
  const [activeView, setActiveView] = useState<StudioView>("dashboard");
  const [dramas, setDramas] = useState<DramaSummary[]>([]);
  const [activeDramaId, setActiveDramaId] = useState<string | null>(null);
  const [providers, setProviders] = useState<ProvidersResponse | null>(null);
  const [settings, setSettings] = useState<StudioSettings>(DEFAULT_SETTINGS);
  const [generatorGenre, setGeneratorGenre] = useState<DramaGenre | undefined>(undefined);
  const [mobileOpen, setMobileOpen] = useState(false);

  const refreshStudio = useCallback(async () => {
    try {
      const [dramaList, statusRes, settingsRes] = await Promise.all([
        api.listDramas(),
        api.getProviderStatus(),
        api.getSettings(),
      ]);
      setDramas(dramaList);
      setProviders(statusRes);
      setSettings((prev) => ({ ...prev, ...settingsRes }));
      setActiveDramaId((prev) => {
        if (prev && dramaList.some((d) => d.id === prev)) return prev;
        return dramaList[0]?.id || null;
      });
    } catch (err) {
      console.error("Failed to load studio state:", err);
    }
  }, []);

  useEffect(() => {
    refreshStudio();
  }, [refreshStudio]);

  const activeDrama = dramas.find((d) => d.id === activeDramaId) || null;

  const handleOpenDrama = (dramaId: string, view: StudioView = "episodes") => {
    setActiveDramaId(dramaId);
    setActiveView(view);
  };

  const handleQuickCreateGenre = (genre: DramaGenre) => {
    setGeneratorGenre(genre);
    setActiveView("generator");
  };

  const handleDramaCreated = async (dramaId: string) => {
    await refreshStudio();
    setActiveDramaId(dramaId);
    setActiveView("episodes");
  };

  return (
    <div className="flex min-h-screen w-full bg-[#0C0A0A] text-[#F5EFE6]">
      <Sidebar
        activeView={activeView}
        onSelectView={(v) => {
          if (v !== "generator") setGeneratorGenre(undefined);
          setActiveView(v);
        }}
        activeDrama={activeDrama}
        dramasCount={dramas.length}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-white/[0.08] bg-[#0C0A0A]/95 px-4 backdrop-blur-sm sm:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="p-2 text-[#A69A8D] hover:text-[#F5EFE6] lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden text-[#877C72] sm:inline whitespace-nowrap">
                Chinese Drama AI Studio
              </span>
              <span className="hidden text-[#877C72] sm:inline" aria-hidden="true">
                /
              </span>
              <span className="truncate font-medium text-[#F5EFE6]">
                {VIEW_TITLES[activeView]}
              </span>
            </div>
          </div>

          <button
            onClick={() => {
              setGeneratorGenre(undefined);
              setActiveView("generator");
            }}
            className="inline-flex items-center gap-1.5 bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#DC2626] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            New Drama
          </button>
        </header>

        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 pt-6 sm:px-8 sm:pt-8">
          {activeView === "dashboard" && (
            <DashboardView
              dramas={dramas}
              providers={providers}
              onNavigate={setActiveView}
              onOpenDrama={handleOpenDrama}
              onQuickCreateGenre={handleQuickCreateGenre}
            />
          )}

          {activeView === "generator" && (
            <DramaGeneratorView
              key={generatorGenre || "default"}
              initialGenre={generatorGenre}
              providers={providers}
              onCreated={handleDramaCreated}
            />
          )}

          {activeView === "projects" && (
            <ProjectsView
              dramas={dramas}
              activeDramaId={activeDramaId}
              onOpenDrama={handleOpenDrama}
              onCreateNew={() => setActiveView("generator")}
              onRefresh={refreshStudio}
            />
          )}

          {activeView === "characters" && (
            <CharactersView
              dramas={dramas}
              activeDramaId={activeDramaId}
              onSelectDrama={setActiveDramaId}
              providers={providers}
              onDataChanged={refreshStudio}
            />
          )}

          {activeView === "episodes" && (
            <EpisodesView
              dramas={dramas}
              activeDramaId={activeDramaId}
              onSelectDrama={setActiveDramaId}
              providers={providers}
              onOpenEditor={() => setActiveView("video")}
              onDataChanged={refreshStudio}
            />
          )}

          {activeView === "voices" && (
            <VoiceLabView
              dramas={dramas}
              activeDramaId={activeDramaId}
              onSelectDrama={setActiveDramaId}
              providers={providers}
              onDataChanged={refreshStudio}
            />
          )}

          {activeView === "video" && (
            <VideoStudioView
              dramas={dramas}
              activeDramaId={activeDramaId}
              onSelectDrama={setActiveDramaId}
              providers={providers}
              settings={settings}
            />
          )}

          {activeView === "settings" && (
            <SettingsView
              settings={settings}
              providers={providers}
              onSettingsSaved={setSettings}
            />
          )}
        </main>
      </div>
    </div>
  );
}
