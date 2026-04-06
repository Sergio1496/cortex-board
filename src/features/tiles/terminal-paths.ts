/**
 * Path helpers for terminal tile runtime data.
 * Stored inside the session's `cortex-environments/terminals/<tile-id>/` folder.
 */

export function terminalLogPath(sessionFolderPath: string, tileId: string): string {
  // Use forward slashes; Rust's PathBuf handles both on Windows
  return `${sessionFolderPath}/cortex-environments/terminals/${tileId}/output.log`;
}
