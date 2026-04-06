import { getCurrentWindow } from "@tauri-apps/api/window";
import { Minus, Square, X, Copy } from "lucide-react";
import { useEffect, useState } from "react";

export function Titlebar() {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const win = getCurrentWindow();
    win.isMaximized().then(setMaximized);
    const unlisten = win.onResized(() => {
      win.isMaximized().then(setMaximized);
    });
    return () => { unlisten.then((fn) => fn()); };
  }, []);

  const win = getCurrentWindow();

  return (
    <div
      className="flex h-9 shrink-0 items-center select-none"
      data-tauri-drag-region
    >
      {/* Left spacer — matches session sidebar (w-60) */}
      <div className="w-60 shrink-0" data-tauri-drag-region />

      {/* Center spacer */}
      <div className="flex-1" data-tauri-drag-region />

      {/* Right — window controls */}
      <div className="flex items-center shrink-0">
        <button
          onClick={() => win.minimize()}
          className="flex h-9 w-11 items-center justify-center text-muted-foreground hover:bg-muted/80 transition-colors"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => win.toggleMaximize()}
          className="flex h-9 w-11 items-center justify-center text-muted-foreground hover:bg-muted/80 transition-colors"
        >
          {maximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
        </button>
        <button
          onClick={() => win.close()}
          className="flex h-9 w-11 items-center justify-center text-muted-foreground hover:bg-red-500 hover:text-white transition-colors"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
