import { useCallback, useEffect, useState } from "react";
import { ChevronRight, Folder, FolderOpen, File as FileIcon, RefreshCw, FolderSearch } from "lucide-react";
import { cn } from "@/lib/utils";
import { listDir, type FileEntry } from "@/features/files/files";

function basename(p: string): string {
  const parts = p.replace(/\\/g, "/").split("/");
  return parts[parts.length - 1] || p;
}

interface FileTreeProps {
  rootFolder: string;
  activeFilePath?: string;
  onOpenFile: (path: string) => void;
  onChangeRoot: () => void;
}

export function FileTree({
  rootFolder,
  activeFilePath,
  onOpenFile,
  onChangeRoot,
}: FileTreeProps) {
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <div className="flex h-full flex-col bg-[hsl(0,0%,9%)] border-r border-white/[0.04]">
      {/* Tree header */}
      <div className="flex items-center gap-1 px-2 py-1.5 border-b border-white/[0.04] shrink-0">
        <span
          className="flex-1 truncate text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground/70"
          title={rootFolder}
        >
          {basename(rootFolder)}
        </span>
        <button
          onClick={() => setRefreshKey((k) => k + 1)}
          title="Refresh"
          className="h-5 w-5 flex items-center justify-center rounded text-muted-foreground/60 hover:bg-white/[0.06] hover:text-foreground transition-colors"
        >
          <RefreshCw className="h-3 w-3" />
        </button>
        <button
          onClick={onChangeRoot}
          title="Change folder"
          className="h-5 w-5 flex items-center justify-center rounded text-muted-foreground/60 hover:bg-white/[0.06] hover:text-foreground transition-colors"
        >
          <FolderSearch className="h-3 w-3" />
        </button>
      </div>

      {/* Tree body */}
      <div className="flex-1 min-h-0 overflow-auto py-1">
        <RootList
          key={`${rootFolder}:${refreshKey}`}
          rootFolder={rootFolder}
          activeFilePath={activeFilePath}
          onOpenFile={onOpenFile}
        />
      </div>
    </div>
  );
}

function RootList({
  rootFolder,
  activeFilePath,
  onOpenFile,
}: {
  rootFolder: string;
  activeFilePath?: string;
  onOpenFile: (path: string) => void;
}) {
  const [entries, setEntries] = useState<FileEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listDir(rootFolder)
      .then((e) => {
        if (!cancelled) setEntries(e);
      })
      .catch((e) => {
        if (!cancelled) setError(String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [rootFolder]);

  if (error) {
    return <div className="px-3 py-2 text-[11px] text-red-300/80">{error}</div>;
  }
  if (!entries) {
    return <div className="px-3 py-2 text-[11px] text-muted-foreground/50">Loading…</div>;
  }
  if (entries.length === 0) {
    return <div className="px-3 py-2 text-[11px] text-muted-foreground/40 italic">Empty folder</div>;
  }

  return (
    <>
      {entries.map((entry) => (
        <TreeNode
          key={entry.path}
          entry={entry}
          level={0}
          activeFilePath={activeFilePath}
          onOpenFile={onOpenFile}
        />
      ))}
    </>
  );
}

interface TreeNodeProps {
  entry: FileEntry;
  level: number;
  activeFilePath?: string;
  onOpenFile: (path: string) => void;
}

function TreeNode({ entry, level, activeFilePath, onOpenFile }: TreeNodeProps) {
  const [expanded, setExpanded] = useState(false);
  const [children, setChildren] = useState<FileEntry[] | null>(null);
  const [loading, setLoading] = useState(false);

  const isActive = !entry.isDir && activeFilePath === entry.path;
  const indent = 8 + level * 12;

  const handleClick = useCallback(async () => {
    if (entry.isDir) {
      if (!expanded && !children) {
        setLoading(true);
        try {
          const list = await listDir(entry.path);
          setChildren(list);
        } catch {
          setChildren([]);
        } finally {
          setLoading(false);
        }
      }
      setExpanded((v) => !v);
    } else {
      onOpenFile(entry.path);
    }
  }, [entry, expanded, children, onOpenFile]);

  return (
    <>
      <button
        onClick={handleClick}
        className={cn(
          "flex w-full items-center gap-1 py-0.5 pr-2 text-[12px] text-left transition-colors",
          isActive
            ? "bg-white/[0.08] text-foreground"
            : "text-muted-foreground hover:bg-white/[0.03] hover:text-foreground",
        )}
        style={{ paddingLeft: `${indent}px` }}
        title={entry.path}
      >
        {entry.isDir ? (
          <ChevronRight
            className={cn(
              "h-3 w-3 shrink-0 transition-transform opacity-60",
              expanded ? "rotate-90" : "",
            )}
          />
        ) : (
          <span className="w-3 shrink-0" />
        )}
        {entry.isDir ? (
          expanded ? (
            <FolderOpen className="h-3.5 w-3.5 shrink-0 text-sky-400/70" />
          ) : (
            <Folder className="h-3.5 w-3.5 shrink-0 text-sky-400/70" />
          )
        ) : (
          <FileIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50" />
        )}
        <span className="truncate">{entry.name}</span>
      </button>
      {expanded && (
        <>
          {loading && (
            <div
              className="text-[10.5px] text-muted-foreground/40 italic py-0.5"
              style={{ paddingLeft: `${indent + 20}px` }}
            >
              Loading…
            </div>
          )}
          {children?.map((child) => (
            <TreeNode
              key={child.path}
              entry={child}
              level={level + 1}
              activeFilePath={activeFilePath}
              onOpenFile={onOpenFile}
            />
          ))}
        </>
      )}
    </>
  );
}
