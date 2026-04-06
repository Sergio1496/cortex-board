import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from "react";
import { SESSION_COLORS } from "./mock-data";
import {
  createSessionOnDisk,
  deleteSession as deleteSessionOnDisk,
  deleteTileOnDisk,
  importSessionFromDisk,
  listSessions,
  loadSession,
  saveCanvas,
  saveTileOnDisk,
  updateSessionMeta,
} from "./persistence";
import {
  browserCleanupOrphans,
  browserLabel,
  closeWebviewNow,
} from "@/features/browser/browser";
import { deleteFile } from "@/features/files/files";
import { terminalLogPath } from "@/features/tiles/terminal-paths";
import { ZOOM_MAX, ZOOM_MIN, type CanvasTile, type Session, type TileType } from "./types";

interface State {
  sessions: Session[];
  activeSessionId: string | null;
  isLoading: boolean;
}

type Action =
  | { type: "HYDRATE"; sessions: Session[] }
  | { type: "SELECT_SESSION"; id: string }
  | { type: "ADD_SESSION"; session: Session }
  | { type: "REMOVE_SESSION"; id: string }
  | { type: "UPDATE_SESSION_META"; id: string; patch: Partial<Pick<Session, "name" | "color" | "pinned">> }
  | { type: "MOVE_TILE"; sessionId: string; tileId: string; x: number; y: number }
  | { type: "RESIZE_TILE"; sessionId: string; tileId: string; width: number; height: number; x: number; y: number }
  | { type: "FOCUS_TILE"; sessionId: string; tileId: string }
  | { type: "ADD_TILE"; sessionId: string; tile: CanvasTile }
  | { type: "CLOSE_TILE"; sessionId: string; tileId: string }
  | { type: "TOGGLE_MAXIMIZE"; sessionId: string; tileId: string }
  | { type: "UPDATE_TILE_STATE"; sessionId: string; tileId: string; state: unknown }
  | { type: "RENAME_TILE"; sessionId: string; tileId: string; title: string }
  | { type: "SET_VIEWPORT"; sessionId: string; pan: { x: number; y: number }; zoom: number }
  | { type: "SET_PAN"; sessionId: string; x: number; y: number }
  | { type: "TOGGLE_SNAP"; sessionId: string }
  | { type: "ARRANGE_TILES"; sessionId: string; viewportWidth: number; viewportHeight: number };

const initial: State = {
  sessions: [],
  activeSessionId: null,
  isLoading: true,
};

function updateSession(state: State, id: string, fn: (s: Session) => Session): State {
  return { ...state, sessions: state.sessions.map((s) => (s.id === id ? fn(s) : s)) };
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "HYDRATE":
      return {
        sessions: action.sessions,
        activeSessionId: action.sessions[0]?.id ?? null,
        isLoading: false,
      };

    case "SELECT_SESSION":
      return { ...state, activeSessionId: action.id };

    case "ADD_SESSION": {
      const existingIdx = state.sessions.findIndex((s) => s.id === action.session.id);
      const nextSessions =
        existingIdx >= 0
          ? state.sessions.map((s) => (s.id === action.session.id ? action.session : s))
          : [...state.sessions, action.session];
      return {
        ...state,
        sessions: nextSessions,
        activeSessionId: action.session.id,
      };
    }

    case "REMOVE_SESSION": {
      const remaining = state.sessions.filter((s) => s.id !== action.id);
      return {
        ...state,
        sessions: remaining,
        activeSessionId:
          state.activeSessionId === action.id
            ? remaining[0]?.id ?? null
            : state.activeSessionId,
      };
    }

    case "UPDATE_SESSION_META":
      return updateSession(state, action.id, (s) => ({ ...s, ...action.patch }));

    case "MOVE_TILE":
      return updateSession(state, action.sessionId, (s) => ({
        ...s,
        tiles: s.tiles.map((t) =>
          t.id === action.tileId
            ? { ...t, x: Math.max(0, action.x), y: Math.max(0, action.y) }
            : t,
        ),
      }));

    case "RESIZE_TILE":
      return updateSession(state, action.sessionId, (s) => ({
        ...s,
        tiles: s.tiles.map((t) =>
          t.id === action.tileId
            ? { ...t, width: action.width, height: action.height, x: Math.max(0, action.x), y: Math.max(0, action.y) }
            : t,
        ),
      }));

    case "FOCUS_TILE": {
      const session = state.sessions.find((s) => s.id === action.sessionId);
      if (!session) return state;
      const maxZ = session.tiles.reduce((m, t) => Math.max(m, t.zIndex), 0);
      const target = session.tiles.find((t) => t.id === action.tileId);
      if (!target || target.zIndex === maxZ) return state;
      return updateSession(state, action.sessionId, (s) => ({
        ...s,
        tiles: s.tiles.map((t) => (t.id === action.tileId ? { ...t, zIndex: maxZ + 1 } : t)),
      }));
    }

    case "ADD_TILE":
      return updateSession(state, action.sessionId, (s) => ({
        ...s,
        tiles: [...s.tiles, action.tile],
      }));

    case "CLOSE_TILE":
      return updateSession(state, action.sessionId, (s) => ({
        ...s,
        tiles: s.tiles.filter((t) => t.id !== action.tileId),
      }));

    case "UPDATE_TILE_STATE":
      return updateSession(state, action.sessionId, (s) => ({
        ...s,
        tiles: s.tiles.map((t) =>
          t.id === action.tileId ? { ...t, state: action.state } : t,
        ),
      }));

    case "RENAME_TILE":
      return updateSession(state, action.sessionId, (s) => ({
        ...s,
        tiles: s.tiles.map((t) =>
          t.id === action.tileId ? { ...t, title: action.title } : t,
        ),
      }));

    case "TOGGLE_MAXIMIZE": {
      const session = state.sessions.find((s) => s.id === action.sessionId);
      if (!session) return state;
      const maxZ = session.tiles.reduce((m, t) => Math.max(m, t.zIndex), 0);
      return updateSession(state, action.sessionId, (s) => ({
        ...s,
        tiles: s.tiles.map((t) => {
          if (t.id !== action.tileId) return t;
          if (t.maximized && t.restoreState) {
            return {
              ...t,
              maximized: false,
              x: t.restoreState.x,
              y: t.restoreState.y,
              width: t.restoreState.width,
              height: t.restoreState.height,
              restoreState: undefined,
              zIndex: maxZ + 1,
            };
          }
          return {
            ...t,
            maximized: true,
            restoreState: { x: t.x, y: t.y, width: t.width, height: t.height },
            zIndex: maxZ + 1,
          };
        }),
      }));
    }

    case "SET_VIEWPORT":
      return updateSession(state, action.sessionId, (s) => ({
        ...s,
        pan: action.pan,
        zoom: Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, action.zoom)),
      }));

    case "SET_PAN":
      return updateSession(state, action.sessionId, (s) => ({
        ...s,
        pan: { x: action.x, y: action.y },
      }));

    case "TOGGLE_SNAP":
      return updateSession(state, action.sessionId, (s) => ({
        ...s,
        snapToGrid: !s.snapToGrid,
      }));

    case "ARRANGE_TILES": {
      const session = state.sessions.find((s) => s.id === action.sessionId);
      if (!session || session.tiles.length === 0) return state;

      // Snap-layout style: resize tiles to fill the viewport exactly.
      const vpW = Math.max(1, action.viewportWidth);
      const vpH = Math.max(1, action.viewportHeight);
      const GAP = 8;
      const PAD_X = 8;
      const PAD_TOP = 8;
      const PAD_BOTTOM = 56; // leave room for the floating bottom toolbar

      const n = session.tiles.length;
      const cols = Math.max(1, Math.ceil(Math.sqrt(n)));
      const rows = Math.max(1, Math.ceil(n / cols));
      const lastRowCount = n - (rows - 1) * cols;

      const availW = Math.max(1, vpW - PAD_X * 2);
      const availH = Math.max(1, vpH - PAD_TOP - PAD_BOTTOM);
      const cellH = (availH - GAP * (rows - 1)) / rows;
      const fullCellW = (availW - GAP * (cols - 1)) / cols;
      const lastRowCellW =
        (availW - GAP * (lastRowCount - 1)) / lastRowCount;

      // Preserve spatial intent: sort by current visual position
      const sorted = [...session.tiles].sort(
        (a, b) => a.y - b.y || a.x - b.x,
      );

      const placed = new Map<
        string,
        { x: number; y: number; width: number; height: number }
      >();

      for (let i = 0; i < sorted.length; i++) {
        const row = Math.floor(i / cols);
        const col = i % cols;
        const isLastRow = row === rows - 1;
        const cellW = isLastRow ? lastRowCellW : fullCellW;
        const x = PAD_X + col * (cellW + GAP);
        const y = PAD_TOP + row * (cellH + GAP);
        placed.set(sorted[i].id, { x, y, width: cellW, height: cellH });
      }

      return updateSession(state, action.sessionId, (s) => ({
        ...s,
        tiles: s.tiles.map((t) => {
          const pos = placed.get(t.id);
          if (!pos) return t;
          return {
            ...t,
            x: pos.x,
            y: pos.y,
            width: pos.width,
            height: pos.height,
            maximized: false,
            restoreState: undefined,
          };
        }),
        pan: { x: 0, y: 0 },
        zoom: 1,
      }));
    }

    default:
      return state;
  }
}

interface SessionContextValue extends State {
  activeSession: Session | null;
  dispatch: React.Dispatch<Action>;
  launchTile: (type: TileType) => void;
  createSession: (name: string, folderPath: string) => Promise<void>;
  importSession: (folderPath: string) => Promise<void>;
  removeSession: (id: string) => Promise<void>;
  togglePin: (id: string) => Promise<void>;
  renameSession: (id: string, name: string) => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

/** Find a world-space position that doesn't overlap any existing tile. */
function findOpenPosition(
  tiles: CanvasTile[],
  newW: number,
  newH: number,
): { x: number; y: number } {
  const GAP = 16;
  const START = 32;
  for (let row = 0; row < 20; row++) {
    for (let col = 0; col < 20; col++) {
      const x = START + col * (newW + GAP);
      const y = START + row * (newH + GAP);
      const overlaps = tiles.some(
        (t) =>
          x < t.x + t.width &&
          x + newW > t.x &&
          y < t.y + t.height &&
          y + newH > t.y,
      );
      if (!overlaps) return { x, y };
    }
  }
  return { x: START + tiles.length * 32, y: START + tiles.length * 32 };
}

const DEFAULT_SIZE: Record<TileType, { width: number; height: number }> = {
  browser: { width: 576, height: 400 },
  terminal: { width: 528, height: 288 },
  editor: { width: 576, height: 384 },
  notes: { width: 448, height: 352 },
};

const DEFAULT_TITLE: Record<TileType, string> = {
  browser: "New Tab",
  terminal: "Terminal",
  editor: "untitled.ts",
  notes: "New Note",
};

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initial);

  const activeSession =
    state.sessions.find((s) => s.id === state.activeSessionId) ?? null;

  // --- Initial load ---
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // Kill orphaned browser webviews from previous dev sessions
        await browserCleanupOrphans();

        const summaries = await listSessions();
        const results = await Promise.allSettled(
          summaries.map((s) => loadSession(s.id)),
        );
        const sessions = results
          .filter((r): r is PromiseFulfilledResult<Session> => r.status === "fulfilled")
          .map((r) => r.value);
        const failed = results.filter((r) => r.status === "rejected");
        if (failed.length > 0)
          console.warn(`[session-store] skipped ${failed.length} broken session(s)`);
        if (!cancelled) dispatch({ type: "HYDRATE", sessions });
      } catch (err) {
        console.error("Failed to load sessions:", err);
        if (!cancelled) dispatch({ type: "HYDRATE", sessions: [] });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // --- Persist tile changes (debounced) + detect deletions ---
  const prevTilesRef = useRef<{ sessionId: string; tiles: Map<string, CanvasTile> } | null>(null);
  useEffect(() => {
    if (state.isLoading || !activeSession) return;

    const prev = prevTilesRef.current;
    const currentMap = new Map(activeSession.tiles.map((t) => [t.id, t]));

    // Detect deletions only within the same session
    if (prev?.sessionId === activeSession.id) {
      for (const [id, oldTile] of prev.tiles) {
        if (!currentMap.has(id)) {
          deleteTileOnDisk(activeSession.id, id).catch(() => {});
          // Cleanup tile-specific runtime data
          if (oldTile.type === "terminal") {
            const logPath = terminalLogPath(activeSession.folderPath, id);
            deleteFile(logPath).catch(() => {});
          } else if (oldTile.type === "browser") {
            closeWebviewNow(browserLabel(id)).catch(() => {});
          }
        }
      }
    }
    prevTilesRef.current = { sessionId: activeSession.id, tiles: currentMap };

    // Skip saving when we just switched sessions
    if (prev?.sessionId !== activeSession.id) return;

    const timer = setTimeout(() => {
      for (const tile of activeSession.tiles) {
        saveTileOnDisk(activeSession.id, tile).catch(() => {});
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [activeSession?.tiles, activeSession?.id, activeSession?.folderPath, state.isLoading]);

  // --- Persist canvas state (debounced) ---
  const prevCanvasRef = useRef<string | null>(null);
  useEffect(() => {
    if (state.isLoading || !activeSession) return;
    if (prevCanvasRef.current !== activeSession.id) {
      prevCanvasRef.current = activeSession.id;
      return; // skip first pass after session switch
    }
    const timer = setTimeout(() => {
      saveCanvas({
        id: activeSession.id,
        pan: activeSession.pan,
        zoom: activeSession.zoom,
        snapToGrid: activeSession.snapToGrid,
      }).catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [
    activeSession?.pan,
    activeSession?.zoom,
    activeSession?.snapToGrid,
    activeSession?.id,
    state.isLoading,
  ]);

  // --- Actions exposed to UI ---

  const launchTile = useCallback(
    (type: TileType) => {
      if (!activeSession) return;
      const maxZ = activeSession.tiles.reduce((m, t) => Math.max(m, t.zIndex), 0);
      const { width: tw, height: th } = DEFAULT_SIZE[type];
      const pos = findOpenPosition(activeSession.tiles, tw, th);
      const tile: CanvasTile = {
        id: `tile-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type,
        title: DEFAULT_TITLE[type],
        x: pos.x,
        y: pos.y,
        width: tw,
        height: th,
        zIndex: maxZ + 1,
      };
      dispatch({ type: "ADD_TILE", sessionId: activeSession.id, tile });
      // Persist immediately
      saveTileOnDisk(activeSession.id, tile).catch(console.error);
    },
    [activeSession],
  );

  const createSession = useCallback(
    async (name: string, folderPath: string) => {
      const id = `ses-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const color = SESSION_COLORS[state.sessions.length % SESSION_COLORS.length];
      try {
        const session = await createSessionOnDisk({ id, name, folderPath, color });
        dispatch({ type: "ADD_SESSION", session });
      } catch (err) {
        console.error("Failed to create session:", err);
        throw err;
      }
    },
    [state.sessions.length],
  );

  const importSession = useCallback(async (folderPath: string) => {
    try {
      const session = await importSessionFromDisk(folderPath);
      // If already in state (by id), switch to it; otherwise add it
      dispatch({ type: "ADD_SESSION", session });
    } catch (err) {
      console.error("Failed to import session:", err);
      throw err;
    }
  }, []);

  const removeSession = useCallback(async (id: string) => {
    try {
      await deleteSessionOnDisk(id, false);
      dispatch({ type: "REMOVE_SESSION", id });
    } catch (err) {
      console.error("Failed to delete session:", err);
    }
  }, []);

  const togglePin = useCallback(
    async (id: string) => {
      const current = state.sessions.find((s) => s.id === id);
      if (!current) return;
      const next = !current.pinned;
      dispatch({ type: "UPDATE_SESSION_META", id, patch: { pinned: next } });
      try {
        await updateSessionMeta({ id, pinned: next });
      } catch (err) {
        console.error("Failed to toggle pin:", err);
      }
    },
    [state.sessions],
  );

  const renameSession = useCallback(async (id: string, name: string) => {
    dispatch({ type: "UPDATE_SESSION_META", id, patch: { name } });
    try {
      await updateSessionMeta({ id, name });
    } catch (err) {
      console.error("Failed to rename session:", err);
    }
  }, []);

  const value = useMemo<SessionContextValue>(
    () => ({
      ...state,
      activeSession,
      dispatch,
      launchTile,
      createSession,
      importSession,
      removeSession,
      togglePin,
      renameSession,
    }),
    [state, activeSession, launchTile, createSession, importSession, removeSession, togglePin, renameSession],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSessions() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSessions must be used within SessionProvider");
  return ctx;
}
