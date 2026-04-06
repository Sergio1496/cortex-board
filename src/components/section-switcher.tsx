import { Globe, ChevronDown, Bookmark, SquareTerminal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ActiveView } from "@/App";

const viewOptions: { id: ActiveView; icon: typeof Globe; label: string }[] = [
  { id: "browser", icon: Globe, label: "Browser" },
  { id: "bookmarks", icon: Bookmark, label: "Bookmarks" },
  { id: "terminal", icon: SquareTerminal, label: "Terminal" },
];

interface SectionSwitcherProps {
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
}

export function SectionSwitcher({ activeView, onNavigate }: SectionSwitcherProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const ActiveIcon = viewOptions.find((v) => v.id === activeView)!.icon;

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1 rounded-md px-1.5 py-1 text-muted-foreground hover:bg-white/[0.06] transition-colors"
      >
        <ActiveIcon className="h-4 w-4" />
        <ChevronDown className="h-3 w-3 opacity-50" />
      </button>

      {open && (
        <div className="absolute top-full left-0 mt-1 w-40 rounded-lg bg-[hsl(0,0%,12%)] border border-white/[0.06] py-1 shadow-xl z-50">
          {viewOptions.map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              onClick={() => { onNavigate(id); setOpen(false); }}
              className={`flex w-full items-center gap-2.5 px-3 py-1.5 text-[13px] transition-colors ${
                activeView === id
                  ? "text-foreground bg-white/[0.06]"
                  : "text-muted-foreground hover:bg-white/[0.04]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
