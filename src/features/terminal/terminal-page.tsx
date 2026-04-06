import { useState, useEffect } from "react";
import { cn } from "@/lib/utils";
import { XtermTerminal } from "./xterm-terminal";
import type { SidebarTab } from "@/layouts/sidebar";

interface TerminalTab {
  id: string;
  name: string;
}

let nextId = 1;

function createTab(): TerminalTab {
  const id = `term-${nextId++}`;
  return { id, name: `Terminal ${nextId - 1}` };
}

interface TerminalPageProps {
  isActive: boolean;
  onTabsChange: (tabs: SidebarTab[]) => void;
  activeTabId: string;
  onActiveTabChange: (id: string) => void;
}

export function TerminalPage({ isActive, onTabsChange, activeTabId, onActiveTabChange }: TerminalPageProps) {
  const [tabs] = useState<TerminalTab[]>(() => {
    const t = createTab();
    return [t];
  });

  // Sync initial tab ID
  useEffect(() => {
    if (tabs.length > 0 && activeTabId !== tabs[0].id) {
      onActiveTabChange(tabs[0].id);
    }
  }, []);

  // Report tabs to parent
  useEffect(() => {
    onTabsChange(tabs.map((t) => ({ id: t.id, title: t.name })));
  }, [tabs, onTabsChange]);

  return (
    <div className="flex h-full flex-col">
      {/* Terminal content — no tab bar here, tabs are in sidebar */}
      <div className="flex-1 bg-[#0a0a0a] relative">
        {tabs.map((tab) => (
          <div
            key={tab.id}
            className={cn(
              "absolute inset-0",
              tab.id === activeTabId ? "visible" : "invisible"
            )}
          >
            <XtermTerminal
              sessionId={tab.id}
              isVisible={isActive && tab.id === activeTabId}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
