import { Globe, SquareTerminal, FileCode, StickyNote, Grid3x3, ZoomIn, ZoomOut, Maximize2, LayoutGrid } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSessions } from "@/features/sessions/session-store";
import type { Session, TileType } from "@/features/sessions/types";

const tileButtons: { type: TileType; icon: typeof Globe; label: string; color: string }[] = [
  { type: "browser", icon: Globe, label: "Browser", color: "hover:text-sky-400" },
  { type: "terminal", icon: SquareTerminal, label: "Terminal", color: "hover:text-emerald-400" },
  { type: "editor", icon: FileCode, label: "Editor", color: "hover:text-amber-400" },
  { type: "notes", icon: StickyNote, label: "Notes", color: "hover:text-rose-400" },
];

interface Props {
  session: Session;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetView: () => void;
  onArrange: () => void;
}

export function CanvasToolbar({ session, onZoomIn, onZoomOut, onResetView, onArrange }: Props) {
  const { launchTile, dispatch } = useSessions();
  const activeSession = session;
  const zoomPct = Math.round(activeSession.zoom * 100);

  return (
    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1 rounded-full bg-[hsl(0,0%,8%)]/85 border border-white/[0.08] px-1.5 py-1 shadow-2xl shadow-black/60 backdrop-blur-md">
      {tileButtons.map(({ type, icon: Icon, label, color }) => (
        <button
          key={type}
          onClick={() => launchTile(type)}
          title={`Add ${label}`}
          className={cn(
            "flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] text-muted-foreground transition-colors",
            color,
            "hover:bg-white/[0.06]",
          )}
        >
          <Icon className="h-3.5 w-3.5" />
          <span>{label}</span>
        </button>
      ))}

      <span className="mx-1 h-4 w-px bg-white/[0.08]" />

      <button
        onClick={() =>
          dispatch({ type: "TOGGLE_SNAP", sessionId: activeSession.id })
        }
        title={`Snap to grid: ${activeSession.snapToGrid ? "ON" : "OFF"}`}
        className={cn(
          "flex h-7 w-7 items-center justify-center rounded-full transition-colors",
          activeSession.snapToGrid
            ? "text-foreground bg-white/[0.08]"
            : "text-muted-foreground/50 hover:bg-white/[0.06] hover:text-muted-foreground",
        )}
      >
        <Grid3x3 className="h-3.5 w-3.5" />
      </button>

      <button
        onClick={onArrange}
        title="Arrange tiles to fit viewport"
        disabled={activeSession.tiles.length === 0}
        className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-white/[0.06] hover:text-foreground transition-colors disabled:opacity-40 disabled:cursor-default disabled:hover:bg-transparent"
      >
        <LayoutGrid className="h-3.5 w-3.5" />
      </button>

      <span className="mx-1 h-4 w-px bg-white/[0.08]" />

      <button
        onClick={onZoomOut}
        title="Zoom out"
        className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-white/[0.06] hover:text-foreground transition-colors"
      >
        <ZoomOut className="h-3.5 w-3.5" />
      </button>
      <button
        onClick={onResetView}
        title="Reset view (100%)"
        className="min-w-[42px] rounded-full px-2 py-0.5 text-[10.5px] font-mono text-muted-foreground hover:bg-white/[0.06] hover:text-foreground transition-colors"
      >
        {zoomPct}%
      </button>
      <button
        onClick={onZoomIn}
        title="Zoom in"
        className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-white/[0.06] hover:text-foreground transition-colors"
      >
        <ZoomIn className="h-3.5 w-3.5" />
      </button>
      <button
        onClick={onResetView}
        title="Reset view"
        className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-white/[0.06] hover:text-foreground transition-colors"
      >
        <Maximize2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
