import { useState, useEffect, useRef } from "react";
import { Search, X, AlertCircle, ChevronLeft, ChevronRight, RotateCw } from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Webview } from "@tauri-apps/api/webview";
import { invoke } from "@tauri-apps/api/core";
import { SectionSwitcher } from "@/components/section-switcher";
import type { SidebarTab } from "@/layouts/sidebar";
import type { ActiveView } from "@/App";

interface Tab {
  id: string;
  label: string;
  title: string;
  url: string;
  created: boolean;
}

interface WebviewEntry {
  wv: Webview;
  label: string;
}

let tabCounter = 0;

function createTabData(): Tab {
  tabCounter++;
  return {
    id: `browser-${tabCounter}`,
    label: `bwv${tabCounter}`,
    title: "New Tab",
    url: "",
    created: false,
  };
}

function normalizeUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  if (/^[\w-]+(\.[\w-]+)+/.test(trimmed)) return "https://" + trimmed;
  return `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
}

interface BrowserPageProps {
  isActive: boolean;
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
  onTabsChange: (tabs: SidebarTab[]) => void;
  activeTabId: string;
  onActiveTabChange: (id: string) => void;
}

export function BrowserPage({ isActive, activeView, onNavigate, onTabsChange, activeTabId, onActiveTabChange }: BrowserPageProps) {
  const [tabs, setTabs] = useState<Tab[]>(() => {
    const t = createTabData();
    return [t];
  });
  const [urlInput, setUrlInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [webviewCount, setWebviewCount] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const webviewsRef = useRef<Map<string, WebviewEntry>>(new Map());

  // Sync initial tab ID to parent
  useEffect(() => {
    if (tabs.length > 0 && activeTabId !== tabs[0].id) {
      onActiveTabChange(tabs[0].id);
    }
  }, []);

  // Report tabs to parent whenever they change
  useEffect(() => {
    onTabsChange(
      tabs.map((t) => ({
        id: t.id,
        title: t.title,
        icon: t.url ? `https://www.google.com/s2/favicons?domain=${new URL(t.url).hostname}&sz=32` : undefined,
      }))
    );
  }, [tabs, onTabsChange]);

  const activeTab = tabs.find((t) => t.id === activeTabId);

  // Refs for async-safe access
  const isActiveRef = useRef(isActive);
  useEffect(() => { isActiveRef.current = isActive; }, [isActive]);
  const activeTabIdRef = useRef(activeTabId);
  useEffect(() => { activeTabIdRef.current = activeTabId; }, [activeTabId]);

  // Show/hide webviews
  useEffect(() => {
    const rect = containerRef.current?.getBoundingClientRect();
    webviewsRef.current.forEach(({ label }, id) => {
      if (isActive && id === activeTabId) {
        if (rect && rect.width > 0 && rect.height > 0) {
          invoke("browser_set_bounds", {
            options: { label, x: rect.left, y: rect.top, width: rect.width, height: rect.height },
          }).catch(console.error);
        }
        invoke("browser_show", { label }).catch(console.error);
      } else {
        invoke("browser_hide", { label }).catch(console.error);
      }
    });
  }, [activeTabId, isActive, webviewCount]);

  // Resize
  useEffect(() => {
    const updateBounds = () => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const entry = webviewsRef.current.get(activeTabId);
      if (entry && isActive) {
        invoke("browser_set_bounds", {
          options: { label: entry.label, x: rect.left, y: rect.top, width: rect.width, height: rect.height },
        }).catch(console.error);
      }
    };
    const observer = new ResizeObserver(updateBounds);
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [activeTabId, isActive]);

  async function createAndNavigate(tab: Tab, url: string) {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    setError(null);

    try {
      const parentWindow = getCurrentWindow();
      const webview = new Webview(parentWindow, tab.label, {
        url, x: rect.left, y: rect.top, width: rect.width, height: rect.height,
      });

      await new Promise<void>((resolve, reject) => {
        webview.once("tauri://created", () => resolve());
        webview.once("tauri://error", (e) => reject(new Error(String(e.payload))));
        setTimeout(() => reject(new Error("Webview creation timed out (10s)")), 10000);
      });

      webviewsRef.current.set(tab.id, { wv: webview, label: tab.label });
      setWebviewCount((c) => c + 1);

      if (!isActiveRef.current || activeTabIdRef.current !== tab.id) {
        invoke("browser_hide", { label: tab.label }).catch(console.error);
      }

      let title = url;
      try { title = new URL(url).hostname; } catch {}

      setTabs((prev) =>
        prev.map((t) => (t.id === tab.id ? { ...t, created: true, url, title } : t))
      );
      setUrlInput(url);
    } catch (err) {
      setError(String(err));
    }
  }

  async function handleNavigate(e: React.FormEvent) {
    e.preventDefault();
    const url = normalizeUrl(urlInput);
    if (!url || !activeTab) return;

    if (!activeTab.created) {
      await createAndNavigate(activeTab, url);
    } else {
      try {
        await invoke("browser_navigate", { label: activeTab.label, url });
        let title = url;
        try { title = new URL(url).hostname; } catch {}
        setTabs((prev) =>
          prev.map((t) => (t.id === activeTabId ? { ...t, url, title } : t))
        );
        setUrlInput(url);
      } catch (err) {
        setError(String(err));
      }
    }
  }

  function goBack() {
    if (activeTab?.created) invoke("browser_go_back", { label: activeTab.label }).catch(console.error);
  }
  function goForward() {
    if (activeTab?.created) invoke("browser_go_forward", { label: activeTab.label }).catch(console.error);
  }
  function doReload() {
    if (activeTab?.created) invoke("browser_reload", { label: activeTab.label }).catch(console.error);
  }

  return (
    <div className="flex h-full flex-col">
      {/* Navigation bar — always visible */}
      <div className="flex h-10 shrink-0 items-center gap-1 px-3" data-tauri-drag-region>
        <SectionSwitcher activeView={activeView} onNavigate={onNavigate} />
        <div className="w-px h-4 bg-white/[0.06] mx-1" />
        <button onClick={goBack} className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-white/[0.06] transition-colors">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button onClick={goForward} className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-white/[0.06] transition-colors">
          <ChevronRight className="h-4 w-4" />
        </button>
        <button onClick={doReload} className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-white/[0.06] transition-colors">
          <RotateCw className="h-3.5 w-3.5" />
        </button>
        <form onSubmit={handleNavigate} className="flex-1 mx-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/40" />
            <input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder={activeTab?.url || "Search or enter URL"}
              className="h-7 w-full rounded-full bg-white/[0.04] pl-9 pr-3 text-xs text-muted-foreground placeholder:text-muted-foreground/30 outline-none ring-1 ring-white/[0.04] focus:ring-white/[0.1] focus:text-foreground transition-all"
            />
          </div>
        </form>
      </div>

      {error && (
        <div className="flex items-center gap-2 bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span className="flex-1">{error}</span>
          <button onClick={() => setError(null)} className="shrink-0"><X className="h-3 w-3" /></button>
        </div>
      )}

      <div ref={containerRef} className="flex-1 relative" />
    </div>
  );
}
