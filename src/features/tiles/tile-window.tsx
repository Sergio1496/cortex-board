import { X, Globe, SquareTerminal, FileCode, StickyNote, Maximize2, Minimize2 } from "lucide-react";
import type { TileType } from "@/features/sessions/types";

const TYPE_ICON: Record<TileType, typeof Globe> = {
  browser: Globe,
  terminal: SquareTerminal,
  editor: FileCode,
  notes: StickyNote,
};

const TYPE_COLOR: Record<TileType, string> = {
  browser: "bg-sky-500",
  terminal: "bg-emerald-500",
  editor: "bg-amber-500",
  notes: "bg-rose-500",
};

interface Props {
  type: TileType;
  title: string;
  isMaximized: boolean;
  onClose: () => void;
  onToggleMaximize: () => void;
  children: React.ReactNode;
}

export function TileWindow({
  type,
  title,
  isMaximized,
  onClose,
  onToggleMaximize,
  children,
}: Props) {
  const Icon = TYPE_ICON[type];
  return (
    <div className="flex h-full w-full flex-col rounded-lg overflow-hidden bg-[hsl(0,0%,10%)] border border-white/[0.08] shadow-2xl shadow-black/60">
      {/* Header (drag handle + double-click to maximize) */}
      <div
        className="tile-header flex h-8 shrink-0 items-center gap-2 border-b border-white/[0.04] bg-[hsl(0,0%,12%)] px-2.5 cursor-move select-none"
        onDoubleClick={(e) => {
          e.stopPropagation();
          onToggleMaximize();
        }}
      >
        <span className={`h-2 w-2 rounded-full ${TYPE_COLOR[type]}`} />
        <Icon className="h-3.5 w-3.5 text-muted-foreground/70 shrink-0" />
        <span className="flex-1 truncate text-[11.5px] text-muted-foreground">{title}</span>

        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggleMaximize();
          }}
          onMouseDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          title={isMaximized ? "Restore" : "Maximize"}
          className="tile-no-drag h-5 w-5 flex items-center justify-center rounded text-muted-foreground/60 hover:bg-white/[0.1] hover:text-foreground transition-colors"
        >
          {isMaximized ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
        </button>

        <button
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          onMouseDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          title="Close"
          className="tile-no-drag h-5 w-5 flex items-center justify-center rounded text-muted-foreground/60 hover:bg-red-500/80 hover:text-white transition-colors"
        >
          <X className="h-3 w-3" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}
