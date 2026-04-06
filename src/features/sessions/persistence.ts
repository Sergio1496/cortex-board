import { invoke } from "@tauri-apps/api/core";
import type { Bookmark, CanvasTile, Session, SessionSummary } from "./types";

export async function listSessions(): Promise<SessionSummary[]> {
  return invoke<SessionSummary[]>("sessions_list");
}

export async function loadSession(id: string): Promise<Session> {
  return invoke<Session>("sessions_load", { id });
}

export async function createSessionOnDisk(args: {
  id: string;
  name: string;
  folderPath: string;
  color: string;
}): Promise<Session> {
  return invoke<Session>("sessions_create", args);
}

export async function importSessionFromDisk(folderPath: string): Promise<Session> {
  return invoke<Session>("sessions_import", { folderPath });
}

export async function deleteSession(
  id: string,
  deleteFolderData = false,
): Promise<void> {
  return invoke("sessions_delete", { id, deleteFolderData });
}

export async function updateSessionMeta(args: {
  id: string;
  name?: string;
  color?: string;
  pinned?: boolean;
}): Promise<SessionSummary> {
  return invoke<SessionSummary>("sessions_update_meta", args);
}

export async function saveCanvas(args: {
  id: string;
  pan: { x: number; y: number };
  zoom: number;
  snapToGrid: boolean;
}): Promise<void> {
  return invoke("sessions_save_canvas", args);
}

export async function saveTileOnDisk(
  sessionId: string,
  tile: CanvasTile,
): Promise<void> {
  return invoke("sessions_save_tile", { sessionId, tile });
}

export async function deleteTileOnDisk(
  sessionId: string,
  tileId: string,
): Promise<void> {
  return invoke("sessions_delete_tile", { sessionId, tileId });
}

export async function saveBookmarkOnDisk(
  sessionId: string,
  bookmark: Bookmark,
): Promise<void> {
  return invoke("sessions_save_bookmark", { sessionId, bookmark });
}

export async function deleteBookmarkOnDisk(
  sessionId: string,
  bookmarkId: string,
): Promise<void> {
  return invoke("sessions_delete_bookmark", { sessionId, bookmarkId });
}
