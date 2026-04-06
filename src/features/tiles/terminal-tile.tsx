import { useEffect, useRef, useState } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { ChevronDown, RotateCw, Terminal as TerminalIcon } from "lucide-react";
import "@xterm/xterm/css/xterm.css";
import type { CanvasTile, TerminalTileState } from "@/features/sessions/types";
import { readFile } from "@/features/files/files";
import { cn } from "@/lib/utils";
import { terminalLogPath } from "./terminal-paths";

interface ShellOption {
  id: string;
  label: string;
  shell: string | undefined;
  args?: string[];
}

const SHELL_OPTIONS: ShellOption[] = [
  { id: "default", label: "Default", shell: undefined },
  { id: "wsl", label: "WSL (Linux)", shell: "wsl.exe" },
  { id: "powershell", label: "PowerShell", shell: "powershell.exe" },
  { id: "pwsh", label: "PowerShell 7", shell: "pwsh.exe" },
  { id: "cmd", label: "Command Prompt", shell: "cmd.exe" },
  { id: "gitbash", label: "Git Bash", shell: "bash.exe", args: ["--login", "-i"] },
];

interface Props {
  tile: CanvasTile;
  sessionFolderPath: string;
  onStateChange: (state: TerminalTileState) => void;
  onTitleChange: (title: string) => void;
}

export function TerminalTile({ tile, sessionFolderPath, onStateChange, onTitleChange }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);

  const initialState = tile.state as TerminalTileState | undefined;
  const [shellId, setShellId] = useState<string>(() => {
    // Try to find matching option from saved state
    if (initialState?.shell) {
      const found = SHELL_OPTIONS.find((o) => o.shell === initialState.shell);
      return found?.id ?? "default";
    }
    return "default";
  });
  const [reloadKey, setReloadKey] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);

  const activeOption = SHELL_OPTIONS.find((o) => o.id === shellId) ?? SHELL_OPTIONS[0];
  const cwd = initialState?.cwd ?? sessionFolderPath;
  const ptyId = `term-${tile.id}-${reloadKey}`;
  const logPath = terminalLogPath(sessionFolderPath, tile.id);

  // Mount / unmount terminal + PTY (re-runs when shell or reload changes)
  useEffect(() => {
    if (!containerRef.current) return;

    const term = new Terminal({
      fontSize: 12.5,
      fontFamily: "'JetBrains Mono', 'Cascadia Code', 'Fira Code', Consolas, monospace",
      theme: {
        background: "#0a0a0a",
        foreground: "#e5e5e5",
        cursor: "#e5e5e5",
        selectionBackground: "#333333",
        black: "#0a0a0a",
        red: "#ef4444",
        green: "#22c55e",
        yellow: "#eab308",
        blue: "#3b82f6",
        magenta: "#a855f7",
        cyan: "#06b6d4",
        white: "#e5e5e5",
      },
      cursorBlink: true,
      scrollback: 5000,
      allowProposedApi: true,
    });

    const fitAddon = new FitAddon();
    const webLinksAddon = new WebLinksAddon();
    term.loadAddon(fitAddon);
    term.loadAddon(webLinksAddon);

    term.open(containerRef.current);
    if (containerRef.current.offsetWidth > 0 && containerRef.current.offsetHeight > 0) {
      fitAddon.fit();
    }
    termRef.current = term;

    let unlistenData: UnlistenFn | null = null;
    let unlistenExit: UnlistenFn | null = null;
    let disposed = false;

    (async () => {
      // Replay saved output before starting new PTY
      try {
        const history = await readFile(logPath);
        if (history && history.length > 0) {
          term.write(history);
          if (!history.endsWith("\n")) term.write("\r\n");
          term.write("\x1b[90m─── session resumed ───\x1b[0m\r\n");
        }
      } catch {
        /* no history yet, fine */
      }

      unlistenData = await listen<string>(`pty-data-${ptyId}`, (event) => {
        term.write(event.payload);
      });
      unlistenExit = await listen(`pty-exit-${ptyId}`, () => {
        term.writeln("\r\n\x1b[90m[process exited]\x1b[0m");
      });

      if (disposed) {
        unlistenData();
        unlistenExit();
        return;
      }

      try {
        await invoke("pty_create", {
          options: {
            id: ptyId,
            rows: term.rows,
            cols: term.cols,
            cwd,
            shell: activeOption.shell,
            args: activeOption.args,
            logPath,
          },
        });
      } catch (err) {
        term.writeln(`\r\n\x1b[31mError starting ${activeOption.label}: ${err}\x1b[0m`);
      }
    })();

    const onData = term.onData((data) => {
      invoke("pty_write", { id: ptyId, data }).catch(() => {});
    });
    const onResize = term.onResize(({ cols, rows }) => {
      invoke("pty_resize", {
        options: { id: ptyId, rows, cols },
      }).catch(() => {});
    });

    const resizeObserver = new ResizeObserver(() => {
      if (containerRef.current && containerRef.current.offsetWidth > 0) {
        fitAddon.fit();
      }
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      disposed = true;
      onData.dispose();
      onResize.dispose();
      resizeObserver.disconnect();
      try { unlistenData?.(); } catch { /* StrictMode race */ }
      try { unlistenExit?.(); } catch { /* StrictMode race */ }
      invoke("pty_kill", { id: ptyId }).catch(() => {});
      term.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ptyId]);

  const handleSelectShell = (option: ShellOption) => {
    setPickerOpen(false);
    if (option.id === shellId) {
      // Just restart with same shell
      setReloadKey((k) => k + 1);
      return;
    }
    setShellId(option.id);
    setReloadKey((k) => k + 1);
    onStateChange({
      cwd,
      shell: option.shell,
      args: option.args,
      shellLabel: option.label,
    });
    onTitleChange(option.label);
  };

  const handleRestart = () => {
    setReloadKey((k) => k + 1);
  };

  return (
    <div className="flex h-full flex-col bg-[#0a0a0a]">
      {/* Mini toolbar */}
      <div className="flex items-center gap-1 border-b border-white/[0.05] bg-[hsl(0,0%,7%)] px-2 py-1 shrink-0 relative">
        <button
          onClick={() => setPickerOpen((o) => !o)}
          className="flex items-center gap-1.5 rounded px-1.5 py-0.5 text-[10.5px] text-muted-foreground hover:bg-white/[0.06] hover:text-foreground transition-colors"
          title="Change shell"
        >
          <TerminalIcon className="h-3 w-3" />
          <span>{activeOption.label}</span>
          <ChevronDown className="h-3 w-3 opacity-50" />
        </button>

        <span className="flex-1 truncate pl-2 text-[10px] font-mono text-muted-foreground/40" title={cwd}>
          {cwd}
        </span>

        <button
          onClick={handleRestart}
          title="Restart shell"
          className="h-5 w-5 flex items-center justify-center rounded text-muted-foreground/60 hover:bg-white/[0.06] hover:text-foreground transition-colors"
        >
          <RotateCw className="h-3 w-3" />
        </button>

        {pickerOpen && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setPickerOpen(false)}
            />
            <div className="absolute top-full left-2 mt-1 z-50 w-48 rounded-md bg-[hsl(0,0%,11%)] border border-white/[0.08] py-1 shadow-xl">
              {SHELL_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  onClick={() => handleSelectShell(option)}
                  className={cn(
                    "flex w-full items-center justify-between px-2.5 py-1.5 text-[11px] transition-colors",
                    option.id === shellId
                      ? "text-foreground bg-white/[0.06]"
                      : "text-muted-foreground hover:bg-white/[0.04] hover:text-foreground",
                  )}
                >
                  <span>{option.label}</span>
                  {option.shell && (
                    <span className="text-[9.5px] font-mono text-muted-foreground/40">
                      {option.shell}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Terminal body */}
      <div className="flex-1 min-h-0 p-1">
        <div ref={containerRef} className="h-full w-full" />
      </div>
    </div>
  );
}
