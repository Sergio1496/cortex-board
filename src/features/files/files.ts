import { invoke } from "@tauri-apps/api/core";

export interface FileEntry {
  name: string;
  path: string;
  isDir: boolean;
  size: number;
}

export async function readFile(path: string): Promise<string> {
  return invoke<string>("files_read", { path });
}

export async function writeFile(path: string, content: string): Promise<void> {
  return invoke("files_write", { path, content });
}

export async function listDir(dir: string): Promise<FileEntry[]> {
  return invoke<FileEntry[]>("files_list", { dir });
}

export async function deleteFile(path: string): Promise<void> {
  return invoke("files_delete", { path });
}
