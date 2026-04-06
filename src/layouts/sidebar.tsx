import { Globe, SquareTerminal, Folder, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ActiveView } from "@/App";

export interface SidebarTab {
  id: string;
  title: string;
  icon?: string;
}

interface SidebarProps {
  activeView: ActiveView;
  tabs: SidebarTab[];
  activeTabId: string;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onAddTab: () => void;
}

export function Sidebar({
  activeView,
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  onAddTab,
}: SidebarProps) {
  return (
    <aside className="flex h-full w-56 shrink-0 flex-col bg-sidebar-background">
      {/* Top drag region — aligns with titlebar */}
      <div className="h-9 shrink-0" data-tauri-drag-region />

      {/* Tabs list */}
      <nav className="flex-1 overflow-y-auto px-2 space-y-0.5">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => onSelectTab(tab.id)}
            className={cn(
              "group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] transition-colors text-left",
              tab.id === activeTabId
                ? "bg-white/[0.08] text-foreground"
                : "text-muted-foreground hover:bg-white/[0.04]"
            )}
          >
            <TabIcon activeView={activeView} favicon={tab.icon} />
            <span className="flex-1 truncate">{tab.title}</span>
            {tabs.length > 1 && (
              <span
                onClick={(e) => { e.stopPropagation(); onCloseTab(tab.id); }}
                className="opacity-0 group-hover:opacity-100 flex h-4 w-4 items-center justify-center rounded hover:bg-white/[0.1] transition-opacity"
              >
                <X className="h-3 w-3" />
              </span>
            )}
          </button>
        ))}
      </nav>

      {/* Bottom — add tab */}
      <div className="p-3">
        <button
          onClick={onAddTab}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs text-muted-foreground/60 hover:bg-white/[0.04] hover:text-muted-foreground transition-colors"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    </aside>
  );
}

function TabIcon({ activeView, favicon }: { activeView: ActiveView; favicon?: string }) {
  if (activeView === "browser") {
    if (favicon) {
      return <img src={favicon} className="h-4 w-4 rounded-sm" alt="" />;
    }
    return <Globe className="h-4 w-4 shrink-0 opacity-60" />;
  }
  if (activeView === "terminal") {
    return <SquareTerminal className="h-4 w-4 shrink-0 opacity-60" />;
  }
  return <Folder className="h-4 w-4 shrink-0 opacity-60" />;
}
