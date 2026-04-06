import { invoke } from "@tauri-apps/api/core";

export interface WebviewBoundsOptions {
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CreateWebviewOptions {
  label: string;
  url: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function browserCreate(options: CreateWebviewOptions): Promise<void> {
  return invoke("browser_create", { options });
}

export function browserNavigate(label: string, url: string): Promise<void> {
  return invoke("browser_navigate", { label, url });
}

export function browserGoBack(label: string): Promise<void> {
  return invoke("browser_go_back", { label });
}

export function browserGoForward(label: string): Promise<void> {
  return invoke("browser_go_forward", { label });
}

export function browserReload(label: string): Promise<void> {
  return invoke("browser_reload", { label });
}

export function browserSetBounds(options: WebviewBoundsOptions): Promise<void> {
  return invoke("browser_set_bounds", { options });
}

export function browserClose(label: string): Promise<void> {
  return invoke("browser_close", { label });
}

export function browserShow(label: string): Promise<void> {
  return invoke("browser_show", { label });
}

export function browserBringToFront(label: string): Promise<void> {
  return invoke("browser_bring_to_front", { label });
}

export function browserHide(label: string): Promise<void> {
  return invoke("browser_hide", { label });
}

export function browserSetZoom(label: string, zoom: number): Promise<void> {
  return invoke("browser_set_zoom", { label, zoom });
}

export function browserList(): Promise<string[]> {
  return invoke<string[]>("browser_list");
}

export function browserCleanupOrphans(): Promise<string[]> {
  return invoke<string[]>("browser_cleanup_orphans");
}

/** Build the webview label from a tile ID */
export function browserLabel(tileId: string): string {
  return `browser-${tileId}`;
}

// ---------------------------------------------------------------------------
// Lifecycle helpers — survive React remounts (e.g. toggle-maximize) by
// deferring the close. Immediate close is used when the tile is deleted.
// ---------------------------------------------------------------------------

const existingWebviews = new Set<string>();
const pendingCloses = new Map<string, number>();

export async function ensureWebview(options: CreateWebviewOptions): Promise<void> {
  const pending = pendingCloses.get(options.label);
  if (pending !== undefined) {
    clearTimeout(pending);
    pendingCloses.delete(options.label);
  }
  if (existingWebviews.has(options.label)) return;
  existingWebviews.add(options.label);
  try {
    await browserCreate(options);
  } catch (e) {
    existingWebviews.delete(options.label);
    throw e;
  }
}

/** Defers the close so a quick remount can cancel it. */
export function scheduleWebviewClose(label: string, delayMs = 150): void {
  if (!existingWebviews.has(label)) return;
  const existing = pendingCloses.get(label);
  if (existing !== undefined) clearTimeout(existing);
  const timer = window.setTimeout(() => {
    pendingCloses.delete(label);
    existingWebviews.delete(label);
    browserClose(label).catch(() => {});
  }, delayMs);
  pendingCloses.set(label, timer);
}

/** Immediate close; used when a tile is permanently removed. */
export async function closeWebviewNow(label: string): Promise<void> {
  const pending = pendingCloses.get(label);
  if (pending !== undefined) {
    clearTimeout(pending);
    pendingCloses.delete(label);
  }
  if (!existingWebviews.has(label)) return;
  existingWebviews.delete(label);
  await browserClose(label).catch(() => {});
}
