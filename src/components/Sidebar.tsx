import {
  BookOpen,
  Clapperboard,
  Film,
  FolderOpen,
  Home,
  Mic,
  Settings,
  Users,
  X,
} from "lucide-react";
import type { DramaSummary, StudioView } from "../types/studio";

interface SidebarProps {
  activeView: StudioView;
  onSelectView: (view: StudioView) => void;
  activeDrama: DramaSummary | null;
  dramasCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: StudioView; label: string; icon: typeof Home }> = [
  { id: "dashboard", label: "Dashboard", icon: Home },
  { id: "generator", label: "Create New Drama", icon: Clapperboard },
  { id: "projects", label: "My Projects", icon: FolderOpen },
  { id: "characters", label: "Characters", icon: Users },
  { id: "episodes", label: "Episodes & Scripts", icon: BookOpen },
  { id: "voices", label: "Voice Studio", icon: Mic },
  { id: "video", label: "Scene & Video Editor", icon: Film },
  { id: "settings", label: "Settings", icon: Settings },
];

export function Sidebar({
  activeView,
  onSelectView,
  activeDrama,
  dramasCount,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const handleNav = (id: StudioView) => {
    onSelectView(id);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[256px] flex-col border-r border-[#D4A84F]/15 bg-[#110E0E] transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/[0.07] px-5">
          <button
            onClick={() => handleNav("dashboard")}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D4A84F]"
          >
            <span className="flex h-7 w-7 items-center justify-center border border-[#D4A84F]/45 bg-[#991B1B] font-editorial text-sm font-bold text-[#F5EFE6]">
              剧
            </span>
            <span className="font-editorial text-lg font-semibold tracking-wide text-[#F5EFE6]">
              Huaju Studio
            </span>
          </button>
          <button
            onClick={onCloseMobile}
            className="p-1.5 text-[#A69A8D] hover:text-[#F5EFE6] lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5">
          <div className="space-y-1">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activeView === id;
              return (
                <button
                  key={id}
                  onClick={() => handleNav(id)}
                  className={`flex w-full items-center justify-between px-3 py-2.5 text-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D4A84F] ${
                    active
                      ? "bg-[#991B1B]/25 text-[#F5EFE6] ring-1 ring-inset ring-[#D4A84F]/30"
                      : "text-[#A69A8D] hover:bg-white/[0.04] hover:text-[#F5EFE6]"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? "text-[#D4A84F]" : "text-[#877C72]"
                      }`}
                    />
                    <span className="truncate">{label}</span>
                  </span>
                  {id === "projects" && (
                    <span className="font-mono text-xs text-[#877C72] tabular-nums">
                      {dramasCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        <div className="border-t border-white/[0.07] p-4">
          <div className="text-xs text-[#877C72]">Active Project</div>
          {activeDrama ? (
            <button
              onClick={() => handleNav("episodes")}
              className="mt-1.5 block w-full text-left group"
            >
              <div className="truncate font-editorial text-base font-semibold text-[#F5EFE6] group-hover:text-[#E9CD8C] transition-colors">
                {activeDrama.title}
              </div>
              <div className="mt-0.5 truncate text-xs text-[#A69A8D]">
                {activeDrama.genre} · {activeDrama.format_type}
              </div>
            </button>
          ) : (
            <div className="mt-1.5 text-xs text-[#A69A8D]">
              No drama selected yet.
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
