import { Plus, Pin, Folder, FolderPlus, FolderInput, X } from "lucide-react";
import { confirm, open } from "@tauri-apps/plugin-dialog";
import { cn } from "@/lib/utils";
import { useSessions } from "./session-store";

function basenameFromPath(p: string): string {
  const normalized = p.replace(/\\/g, "/").replace(/\/+$/, "");
  const parts = normalized.split("/");
  return parts[parts.length - 1] || "Session";
}

export function SessionSidebar() {
  const {
    sessions,
    activeSessionId,
    isLoading,
    dispatch,
    createSession,
    importSession,
    togglePin,
    removeSession,
  } = useSessions();

  const handleRemoveSession = async (id: string, name: string) => {
    const confirmed = await confirm(
      `This removes it from Cortex. Files on disk stay intact and you can import it again later.`,
      { title: `Close session "${name}"?`, kind: "warning" },
    );
    if (!confirmed) return;
    await removeSession(id);
  };

  const handleNewSession = async () => {
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: "Select folder for new session",
      });
      if (!selected || typeof selected !== "string") return;
      const name = basenameFromPath(selected);
      await createSession(name, selected);
    } catch (err) {
      console.error("Failed to create session:", err);
      alert(`Could not create session: ${err}`);
    }
  };

  const handleImportSession = async () => {
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: "Select a folder with an existing Cortex session",
      });
      if (!selected || typeof selected !== "string") return;
      await importSession(selected);
    } catch (err) {
      console.error("Failed to import session:", err);
      alert(`Could not import session: ${err}`);
    }
  };

  const sorted = [...sessions].sort((a, b) => {
    if (a.pinned !== b.pinned) return Number(b.pinned) - Number(a.pinned);
    return b.lastOpenedAt - a.lastOpenedAt;
  });

  return (
    <aside className="flex h-full w-60 shrink-0 flex-col bg-[hsl(0,0%,5%)] border-r border-white/[0.04]">
      <div className="h-9 shrink-0" data-tauri-drag-region />

      <div className="px-3 pb-2 flex items-center justify-between">
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground/50 font-medium">
          Sessions
        </span>
        <span className="text-[10px] text-muted-foreground/40">{sessions.length}</span>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 pb-2 space-y-0.5">
        {isLoading ? (
          <LoadingSkeleton />
        ) : sessions.length === 0 ? (
          <EmptyState onCreate={handleNewSession} />
        ) : (
          sorted.map((s) => {
            const active = s.id === activeSessionId;
            return (
              <div
                key={s.id}
                onClick={() => dispatch({ type: "SELECT_SESSION", id: s.id })}
                className={cn(
                  "group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 cursor-pointer transition-colors text-left",
                  active ? "bg-white/[0.07]" : "hover:bg-white/[0.04]",
                )}
              >
                <span
                  className={cn(
                    "h-2 w-2 rounded-full shrink-0 transition-all",
                    active ? "ring-2 ring-offset-2 ring-offset-[hsl(0,0%,5%)]" : "",
                  )}
                  style={{
                    backgroundColor: s.color,
                    boxShadow: active ? `0 0 8px ${s.color}` : undefined,
                  }}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        "text-[13px] truncate",
                        active ? "text-foreground font-medium" : "text-muted-foreground",
                      )}
                    >
                      {s.name}
                    </span>
                    {s.pinned && (
                      <Pin className="h-2.5 w-2.5 text-muted-foreground/50 fill-current shrink-0" />
                    )}
                  </div>
                  <div className="text-[10px] font-mono text-muted-foreground/40 truncate">
                    {s.folderPath}
                  </div>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      togglePin(s.id);
                    }}
                    title={s.pinned ? "Unpin" : "Pin"}
                    className={cn(
                      "h-5 w-5 flex items-center justify-center rounded transition-opacity",
                      "hover:bg-white/[0.08]",
                      s.pinned
                        ? "opacity-100 text-muted-foreground"
                        : "opacity-0 group-hover:opacity-100 text-muted-foreground/60",
                    )}
                  >
                    <Pin className={cn("h-3 w-3", s.pinned && "fill-current")} />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveSession(s.id, s.name);
                    }}
                    title="Close session"
                    className="h-5 w-5 flex items-center justify-center rounded opacity-0 group-hover:opacity-100 text-muted-foreground/60 hover:bg-red-500/80 hover:text-white transition-colors"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </nav>

      <div className="border-t border-white/[0.04] p-2 space-y-0.5">
        <button
          onClick={handleNewSession}
          title="Create a new session in a folder"
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] text-muted-foreground hover:bg-white/[0.05] hover:text-foreground transition-colors"
        >
          <div className="h-5 w-5 flex items-center justify-center rounded bg-white/[0.06]">
            <Plus className="h-3.5 w-3.5" />
          </div>
          <span className="flex-1 text-left">New session</span>
          <Folder className="h-3 w-3 opacity-40" />
        </button>
        <button
          onClick={handleImportSession}
          title="Import an existing Cortex session from a folder"
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[11.5px] text-muted-foreground/70 hover:bg-white/[0.04] hover:text-muted-foreground transition-colors"
        >
          <div className="h-5 w-5 flex items-center justify-center rounded">
            <FolderInput className="h-3.5 w-3.5" />
          </div>
          <span className="flex-1 text-left">Import session</span>
        </button>
      </div>
    </aside>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-1.5 px-1 pt-2">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center gap-2.5 px-2 py-2">
          <div className="h-2 w-2 rounded-full bg-white/[0.06]" />
          <div className="flex-1 space-y-1">
            <div className="h-2.5 w-20 rounded bg-white/[0.06]" />
            <div className="h-2 w-32 rounded bg-white/[0.04]" />
          </div>
        </div>
      ))}
    </div>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="flex flex-col items-center text-center px-3 py-10 gap-3">
      <div className="h-10 w-10 rounded-xl bg-white/[0.04] border border-white/[0.06] flex items-center justify-center">
        <FolderPlus className="h-5 w-5 text-muted-foreground/60" />
      </div>
      <div className="space-y-1">
        <div className="text-[12px] font-medium text-foreground/80">No sessions yet</div>
        <div className="text-[11px] text-muted-foreground/60 leading-snug">
          Create a session pointing to a folder on disk.
        </div>
      </div>
      <button
        onClick={onCreate}
        className="mt-1 rounded-md bg-white/[0.08] hover:bg-white/[0.12] px-3 py-1.5 text-[11.5px] font-medium text-foreground transition-colors"
      >
        Create session
      </button>
    </div>
  );
}
