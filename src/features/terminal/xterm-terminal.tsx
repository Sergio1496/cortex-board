import { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { invoke } from "@tauri-apps/api/core";
import { listen, UnlistenFn } from "@tauri-apps/api/event";
import "@xterm/xterm/css/xterm.css";

interface XtermTerminalProps {
  sessionId: string;
  isVisible: boolean;
}

export function XtermTerminal({ sessionId, isVisible }: XtermTerminalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);

  // Re-fit when becoming visible (container may have had zero dimensions)
  useEffect(() => {
    if (isVisible && fitAddonRef.current) {
      requestAnimationFrame(() => {
        fitAddonRef.current?.fit();
      });
    }
  }, [isVisible]);

  useEffect(() => {
    if (!containerRef.current) return;

    const term = new Terminal({
      fontSize: 13,
      fontFamily: "'JetBrains Mono', 'Cascadia Code', 'Fira Code', monospace",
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

    // Only fit if container has real dimensions (not invisible)
    if (containerRef.current.offsetWidth > 0 && containerRef.current.offsetHeight > 0) {
      fitAddon.fit();
    }

    termRef.current = term;
    fitAddonRef.current = fitAddon;

    let unlistenData: UnlistenFn | null = null;
    let unlistenExit: UnlistenFn | null = null;
    let disposed = false;

    // Register listeners BEFORE creating PTY to avoid losing first output
    (async () => {
      unlistenData = await listen<string>(`pty-data-${sessionId}`, (event) => {
        term.write(event.payload);
      });
      unlistenExit = await listen(`pty-exit-${sessionId}`, () => {
        term.writeln("\r\n[Process exited]");
      });

      if (disposed) {
        unlistenData();
        unlistenExit();
        return;
      }

      // Now create the PTY
      try {
        await invoke("pty_create", {
          options: { id: sessionId, rows: term.rows, cols: term.cols, cwd: null },
        });
      } catch (err) {
        term.writeln(`\r\nError creating PTY: ${err}`);
      }
    })();

    const onData = term.onData((data) => {
      invoke("pty_write", { id: sessionId, data }).catch(console.error);
    });

    const onResize = term.onResize(({ cols, rows }) => {
      invoke("pty_resize", {
        options: { id: sessionId, rows, cols },
      }).catch(console.error);
    });

    const resizeObserver = new ResizeObserver(() => {
      // Only fit if container is visible (avoid zero-dimension fits)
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
      unlistenData?.();
      unlistenExit?.();
      invoke("pty_kill", { id: sessionId }).catch(console.error);
      term.dispose();
    };
  }, [sessionId]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full"
      style={{ padding: "4px" }}
    />
  );
}
