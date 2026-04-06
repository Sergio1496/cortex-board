export type TileType = "browser" | "terminal" | "editor" | "notes";

export interface Bookmark {
  id: string;
  title: string;
  url: string;
  favicon?: string;
}

export interface CanvasTile {
  id: string;
  type: TileType;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  maximized?: boolean;
  /** Saved position/size to restore from maximized */
  restoreState?: { x: number; y: number; width: number; height: number };
  /** Per-tile runtime state (shape depends on type) */
  state?: unknown;
}

export interface EditorTileState {
  /** Root folder shown in the file tree (defaults to session folderPath) */
  rootFolder?: string;
  /** Currently open file in the editor */
  filePath?: string;
  /** Whether the file tree panel is visible */
  treeVisible?: boolean;
}

export interface BrowserTileState {
  /** Current URL loaded in the webview */
  url?: string;
}

export interface TerminalTileState {
  /** Initial working directory for the shell (defaults to session folderPath) */
  cwd?: string;
  /** Shell command to spawn (e.g., "wsl.exe", "powershell.exe"). Undefined = system default */
  shell?: string;
  /** Args passed to the shell binary */
  args?: string[];
  /** Human label for the chosen shell */
  shellLabel?: string;
}

export interface SessionSummary {
  id: string;
  name: string;
  color: string;
  pinned: boolean;
  /** Absolute folder path where session data is stored */
  folderPath: string;
  createdAt: number;
  lastOpenedAt: number;
}

export interface Session extends SessionSummary {
  bookmarks: Bookmark[];
  tiles: CanvasTile[];
  /** Canvas viewport state */
  pan: { x: number; y: number };
  zoom: number;
  snapToGrid: boolean;
}

export const ZOOM_MIN = 0.25;
export const ZOOM_MAX = 2.5;
export const GRID_SIZE = 16;
