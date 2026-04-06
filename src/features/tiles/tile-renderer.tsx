import { useCallback } from "react";
import { useSessions } from "@/features/sessions/session-store";
import type {
  BrowserTileState,
  CanvasTile,
  EditorTileState,
  Session,
  TerminalTileState,
} from "@/features/sessions/types";
import { BrowserTile } from "./browser-tile";
import { EditorTile } from "./editor-tile";
import { MockTile } from "./mock-tiles";
import { TerminalTile } from "./terminal-tile";

interface Props {
  tile: CanvasTile;
  session: Session;
}

export function TileRenderer({ tile, session }: Props) {
  const { dispatch } = useSessions();
  const sessionId = session.id;
  const tileId = tile.id;

  const onStateChange = useCallback(
    (state: EditorTileState | TerminalTileState | BrowserTileState) => {
      dispatch({
        type: "UPDATE_TILE_STATE",
        sessionId,
        tileId,
        state,
      });
    },
    [dispatch, sessionId, tileId],
  );

  const onTitleChange = useCallback(
    (title: string) => {
      dispatch({
        type: "RENAME_TILE",
        sessionId,
        tileId,
        title,
      });
    },
    [dispatch, sessionId, tileId],
  );

  switch (tile.type) {
    case "editor":
      return (
        <EditorTile
          tile={tile}
          sessionFolderPath={session.folderPath}
          onStateChange={onStateChange}
          onTitleChange={onTitleChange}
        />
      );
    case "terminal":
      return (
        <TerminalTile
          tile={tile}
          sessionFolderPath={session.folderPath}
          onStateChange={onStateChange}
          onTitleChange={onTitleChange}
        />
      );
    case "browser": {
      // When maximized the tile is outside the CSS transform → zoom = 1.
      // When another tile is maximized, hide non-maximized browser webviews
      // so they don't overlap (native webviews ignore HTML z-order).
      const anyMaximized = session.tiles.some((t) => t.maximized);
      return (
        <BrowserTile
          tile={tile}
          canvasZoom={tile.maximized ? 1 : session.zoom}
          hidden={anyMaximized && !tile.maximized}
          onStateChange={onStateChange}
        />
      );
    }
    case "notes":
      return <MockTile type={tile.type} title={tile.title} />;
  }
}
