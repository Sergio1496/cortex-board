import { useCallback, useEffect, useRef, useState } from "react";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { LanguageDescription } from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import { oneDark } from "@codemirror/theme-one-dark";
import { basicSetup } from "codemirror";
import { open } from "@tauri-apps/plugin-dialog";
import { PanelLeftClose, PanelLeftOpen, Save, AlertTriangle } from "lucide-react";
import { readFile, writeFile } from "@/features/files/files";
import type { CanvasTile, EditorTileState } from "@/features/sessions/types";
import { FileTree } from "./file-tree";

interface Props {
  tile: CanvasTile;
  sessionFolderPath: string;
  onStateChange: (state: EditorTileState) => void;
  onTitleChange: (title: string) => void;
}

function basename(p: string): string {
  const parts = p.replace(/\\/g, "/").split("/");
  return parts[parts.length - 1] || p;
}

export function EditorTile({
  tile,
  sessionFolderPath,
  onStateChange,
  onTitleChange,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const languageCompartment = useRef(new Compartment());
  const savedContentRef = useRef<string>("");
  const saveHandlerRef = useRef<() => void>(() => {});

  const initialState = tile.state as EditorTileState | undefined;
  const [rootFolder, setRootFolder] = useState<string>(
    initialState?.rootFolder ?? sessionFolderPath,
  );
  const [filePath, setFilePath] = useState<string | undefined>(initialState?.filePath);
  const [treeVisible, setTreeVisible] = useState<boolean>(
    initialState?.treeVisible ?? true,
  );
  const [content, setContent] = useState("");
  const [isDirty, setIsDirty] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Persist state changes up to the store
  useEffect(() => {
    onStateChange({ rootFolder, filePath, treeVisible });
  }, [rootFolder, filePath, treeVisible, onStateChange]);

  // Initialize CodeMirror once
  useEffect(() => {
    if (!containerRef.current || viewRef.current) return;
    const view = new EditorView({
      state: EditorState.create({
        doc: "",
        extensions: [
          basicSetup,
          oneDark,
          languageCompartment.current.of([]),
          EditorView.theme({
            "&": { height: "100%", fontSize: "12.5px" },
            ".cm-scroller": { fontFamily: "'JetBrains Mono', Consolas, monospace" },
          }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              const next = update.state.doc.toString();
              setContent(next);
              setIsDirty(next !== savedContentRef.current);
            }
          }),
          keymap.of([
            {
              key: "Mod-s",
              preventDefault: true,
              run: () => {
                saveHandlerRef.current();
                return true;
              },
            },
          ]),
        ],
      }),
      parent: containerRef.current,
    });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  // Load file when filePath changes
  useEffect(() => {
    if (!filePath) {
      savedContentRef.current = "";
      setContent("");
      setIsDirty(false);
      const view = viewRef.current;
      if (view) {
        view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: "" } });
      }
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    setError(null);
    readFile(filePath)
      .then(async (text) => {
        if (cancelled) return;
        savedContentRef.current = text;
        setContent(text);
        setIsDirty(false);
        const view = viewRef.current;
        if (view) {
          view.dispatch({
            changes: { from: 0, to: view.state.doc.length, insert: text },
          });
        }
        const desc = LanguageDescription.matchFilename(languages, filePath);
        if (view) {
          if (desc) {
            try {
              const support = await desc.load();
              if (!cancelled && viewRef.current) {
                viewRef.current.dispatch({
                  effects: languageCompartment.current.reconfigure(support),
                });
              }
            } catch {
              /* ignore */
            }
          } else {
            view.dispatch({
              effects: languageCompartment.current.reconfigure([]),
            });
          }
        }
      })
      .catch((e) => {
        if (!cancelled) setError(String(e));
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filePath]);

  const handleSave = useCallback(async () => {
    if (!filePath) return;
    try {
      await writeFile(filePath, content);
      savedContentRef.current = content;
      setIsDirty(false);
    } catch (e) {
      setError(String(e));
    }
  }, [filePath, content]);
  saveHandlerRef.current = handleSave;

  const handleOpenFile = useCallback(
    (path: string) => {
      setFilePath(path);
      onTitleChange(basename(path));
    },
    [onTitleChange],
  );

  const handleChangeRoot = useCallback(async () => {
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        defaultPath: rootFolder,
        title: "Open folder",
      });
      if (!selected || typeof selected !== "string") return;
      setRootFolder(selected);
    } catch (e) {
      setError(String(e));
    }
  }, [rootFolder]);

  const displayName = filePath ? basename(filePath) : null;

  return (
    <div className="flex h-full bg-[#282c34]">
      {/* File tree panel */}
      {treeVisible && (
        <div className="w-[200px] shrink-0">
          <FileTree
            rootFolder={rootFolder}
            activeFilePath={filePath}
            onOpenFile={handleOpenFile}
            onChangeRoot={handleChangeRoot}
          />
        </div>
      )}

      {/* Editor panel */}
      <div className="flex flex-1 min-w-0 flex-col">
        {/* Toolbar */}
        <div className="flex items-center gap-1.5 border-b border-white/[0.04] bg-[hsl(0,0%,11%)] px-2 py-1.5 shrink-0">
          <button
            onClick={() => setTreeVisible((v) => !v)}
            title={treeVisible ? "Hide tree" : "Show tree"}
            className="h-6 w-6 flex items-center justify-center rounded text-muted-foreground/60 hover:bg-white/[0.06] hover:text-foreground transition-colors"
          >
            {treeVisible ? (
              <PanelLeftClose className="h-3.5 w-3.5" />
            ) : (
              <PanelLeftOpen className="h-3.5 w-3.5" />
            )}
          </button>
          <span className="mx-0.5 h-3 w-px bg-white/[0.08]" />
          {displayName ? (
            <>
              <span className="flex-1 truncate text-[11px] font-mono text-muted-foreground">
                {displayName}
                {isDirty && <span className="ml-1.5 text-amber-400">●</span>}
              </span>
              <button
                onClick={handleSave}
                disabled={!isDirty}
                className="flex items-center gap-1.5 rounded px-2 py-0.5 text-[11px] transition-colors disabled:opacity-40 disabled:cursor-default enabled:hover:bg-white/[0.06] enabled:text-muted-foreground enabled:hover:text-foreground"
                title="Save (Ctrl+S)"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Save</span>
              </button>
            </>
          ) : (
            <span className="flex-1 text-[11px] text-muted-foreground/50">
              {treeVisible ? "Select a file from the tree" : "No file open"}
            </span>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 relative">
          {error && (
            <div className="absolute top-2 left-2 right-2 z-10 flex items-start gap-2 rounded-md bg-red-950/80 border border-red-500/40 px-2.5 py-1.5 text-[11px] text-red-200 backdrop-blur-sm">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span className="flex-1">{error}</span>
              <button
                onClick={() => setError(null)}
                className="text-red-300/60 hover:text-red-200"
              >
                ×
              </button>
            </div>
          )}
          {isLoading && (
            <div className="absolute top-2 right-2 z-10 rounded bg-black/40 px-2 py-0.5 text-[10px] text-muted-foreground backdrop-blur-sm">
              loading…
            </div>
          )}
          <div ref={containerRef} className="h-full w-full" />
        </div>
      </div>
    </div>
  );
}
