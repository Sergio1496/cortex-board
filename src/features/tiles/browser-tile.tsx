import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, RotateCw, Lock } from "lucide-react";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import {
  browserBringToFront,
  browserGoBack,
  browserGoForward,
  browserHide,
  browserLabel,
  browserNavigate,
  browserReload,
  browserSetBounds,
  browserSetZoom,
  browserShow,
  ensureWebview,
  scheduleWebviewClose,
} from "@/features/browser/browser";
import type { BrowserTileState, CanvasTile } from "@/features/sessions/types";

interface Props {
  tile: CanvasTile;
  canvasZoom: number;
  /** Hide the webview (e.g. another tile is maximized over this one) */
  hidden?: boolean;
  onStateChange: (state: BrowserTileState) => void;
}

const DEFAULT_URL = "https://www.google.com";

function normalizeUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return DEFAULT_URL;
  // Already has a scheme
  if (/^[a-z][a-z0-9+\-.]*:\/\//i.test(trimmed)) return trimmed;
  if (/^(about|data|javascript|file):/i.test(trimmed)) return trimmed;
  // localhost / IP
  if (/^(localhost|\d+\.\d+\.\d+\.\d+)(:\d+)?(\/|$)/i.test(trimmed)) {
    return "http://" + trimmed;
  }
  // Domain-ish (no spaces, contains a dot)
  if (!/\s/.test(trimmed) && /\./.test(trimmed)) {
    return "https://" + trimmed;
  }
  // Otherwise treat as a search query
  return "https://www.google.com/search?q=" + encodeURIComponent(trimmed);
}

export function BrowserTile({ tile, canvasZoom, hidden, onStateChange }: Props) {
  const initialState = tile.state as BrowserTileState | undefined;
  const [currentUrl, setCurrentUrl] = useState<string>(
    initialState?.url ?? DEFAULT_URL,
  );
  const [urlInput, setUrlInput] = useState<string>(
    initialState?.url ?? DEFAULT_URL,
  );
  const placeholderRef = useRef<HTMLDivElement>(null);
  const label = browserLabel(tile.id);
  const lastBoundsRef = useRef<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  // Persist URL state up to the store
  const onStateChangeRef = useRef(onStateChange);
  onStateChangeRef.current = onStateChange;
  useEffect(() => {
    onStateChangeRef.current({ url: currentUrl });
  }, [currentUrl]);

  // Listen to navigation events from the webview
  useEffect(() => {
    let unlisten: UnlistenFn | null = null;
    let cancelled = false;
    listen<{ label: string; url: string }>("browser-navigated", (event) => {
      if (event.payload.label === label) {
        setCurrentUrl(event.payload.url);
        setUrlInput(event.payload.url);
      }
    })
      .then((fn) => {
        if (cancelled) {
          // StrictMode unmounted before listen resolved — clean up silently
          Promise.resolve(fn()).catch(() => {});
        } else {
          unlisten = fn;
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (unlisten) Promise.resolve(unlisten()).catch(() => {});
    };
  }, [label]);

  // Create webview on mount (or adopt existing one). Defer close on unmount
  // so a quick remount — e.g. toggle-maximize — can cancel it.
  useEffect(() => {
    const el = placeholderRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const createArgs = {
      label,
      url: currentUrl,
      x: rect.left,
      y: rect.top,
      width: Math.max(1, rect.width),
      height: Math.max(1, rect.height),
    };
    ensureWebview(createArgs)
      .then(() => {
        webviewReadyRef.current = true;
      })
      .catch((e) => {
        console.error("[browser-tile] create failed:", e);
      });
    return () => {
      scheduleWebviewClose(label);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [label]);

  // Sync webview content zoom with canvas zoom so text/elements scale properly.
  useEffect(() => {
    if (webviewReadyRef.current) {
      browserSetZoom(label, canvasZoom).catch(() => {});
    }
  }, [label, canvasZoom]);

  // When this tile gets focused (z-index changes), bring its webview to front
  // so it renders above other overlapping browser webviews.
  useEffect(() => {
    if (webviewReadyRef.current && !hidden) {
      browserBringToFront(label).catch(() => {});
    }
  }, [label, tile.zIndex, hidden]);

  // Continuously sync bounds via rAF (catches drag, pan, zoom, resize, maximize).
  // Hides the webview when forced hidden (another tile maximized), or when
  // any edge overflows the canvas viewport.
  const webviewReadyRef = useRef(false);
  const wasHiddenRef = useRef(false);
  const hiddenRef = useRef(hidden);
  hiddenRef.current = hidden;
  useEffect(() => {
    const canvasEl = document.querySelector<HTMLElement>(
      "[data-canvas-viewport]",
    );
    let rafId: number;
    const tick = () => {
      if (!webviewReadyRef.current) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      // Force-hidden by parent (e.g. another tile is maximized)
      if (hiddenRef.current) {
        if (!wasHiddenRef.current) {
          wasHiddenRef.current = true;
          browserHide(label).catch(() => {});
        }
        rafId = requestAnimationFrame(tick);
        return;
      }

      const el = placeholderRef.current;
      if (el) {
        const rect = el.getBoundingClientRect();

        // Clip webview bounds to the canvas viewport so it doesn't render
        // over the sidebar, titlebar, or other UI outside the canvas.
        let clippedLeft = rect.left;
        let clippedTop = rect.top;
        let clippedRight = rect.right;
        let clippedBottom = rect.bottom;

        if (canvasEl) {
          const vp = canvasEl.getBoundingClientRect();
          clippedLeft = Math.max(clippedLeft, vp.left);
          clippedTop = Math.max(clippedTop, vp.top);
          clippedRight = Math.min(clippedRight, vp.right);
          clippedBottom = Math.min(clippedBottom, vp.bottom);

          // Completely outside viewport — hide
          if (clippedLeft >= clippedRight || clippedTop >= clippedBottom) {
            if (!wasHiddenRef.current) {
              wasHiddenRef.current = true;
              browserHide(label).catch(() => {});
            }
            rafId = requestAnimationFrame(tick);
            return;
          }
        }

        if (wasHiddenRef.current) {
          wasHiddenRef.current = false;
          browserShow(label).catch(() => {});
        }

        const next = {
          x: Math.round(clippedLeft),
          y: Math.round(clippedTop),
          width: Math.max(1, Math.round(clippedRight - clippedLeft)),
          height: Math.max(1, Math.round(clippedBottom - clippedTop)),
        };
        const prev = lastBoundsRef.current;
        if (
          !prev ||
          prev.x !== next.x ||
          prev.y !== next.y ||
          prev.width !== next.width ||
          prev.height !== next.height
        ) {
          lastBoundsRef.current = next;
          browserSetBounds({ label, ...next }).catch(() => {});
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [label]);

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const target = normalizeUrl(urlInput);
      setUrlInput(target);
      browserNavigate(label, target).catch((err) =>
        console.error("browser_navigate failed:", err),
      );
    },
    [urlInput, label],
  );

  const isSecure = currentUrl.startsWith("https://");

  return (
    <div className="flex h-full flex-col bg-[hsl(0,0%,10%)]">
      <div className="flex items-center gap-1 border-b border-white/[0.04] px-2 py-1.5 tile-no-drag">
        <button
          onClick={() => browserGoBack(label)}
          className="h-6 w-6 flex items-center justify-center rounded text-muted-foreground/60 hover:bg-white/[0.06] hover:text-foreground transition-colors"
          title="Back"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => browserGoForward(label)}
          className="h-6 w-6 flex items-center justify-center rounded text-muted-foreground/60 hover:bg-white/[0.06] hover:text-foreground transition-colors"
          title="Forward"
        >
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => browserReload(label)}
          className="h-6 w-6 flex items-center justify-center rounded text-muted-foreground/60 hover:bg-white/[0.06] hover:text-foreground transition-colors"
          title="Reload"
        >
          <RotateCw className="h-3.5 w-3.5" />
        </button>
        <form onSubmit={handleSubmit} className="flex-1">
          <div className="flex items-center gap-1.5 rounded bg-[hsl(0,0%,13%)] border border-white/[0.06] px-2 py-0.5 text-[11px]">
            <Lock
              className={`h-3 w-3 shrink-0 ${isSecure ? "text-emerald-500/70" : "text-muted-foreground/40"}`}
            />
            <input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              className="flex-1 bg-transparent outline-none font-mono text-muted-foreground focus:text-foreground"
              spellCheck={false}
            />
          </div>
        </form>
      </div>
      <div ref={placeholderRef} className="flex-1" />
    </div>
  );
}
