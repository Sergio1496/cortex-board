import { useCallback, useEffect, useRef, useState } from "react";
import { Info } from "lucide-react";
import { Rnd } from "react-rnd";
import { TileRenderer } from "@/features/tiles/tile-renderer";
import { TileWindow } from "@/features/tiles/tile-window";
import { CanvasToolbar } from "@/features/canvas/canvas-toolbar";
import { useSessions } from "./session-store";
import { GRID_SIZE, ZOOM_MAX, ZOOM_MIN, type CanvasTile } from "./types";

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

/** True when rect (x,y,w,h) overlaps any tile except `excludeId`. */
function hasOverlap(
  x: number, y: number, w: number, h: number,
  tiles: CanvasTile[], excludeId: string,
): boolean {
  return tiles.some(
    (t) =>
      t.id !== excludeId &&
      !t.maximized &&
      x < t.x + t.width &&
      x + w > t.x &&
      y < t.y + t.height &&
      y + h > t.y,
  );
}

/**
 * Push (x,y) to the nearest non-overlapping position by sliding to the
 * closest edge of each blocking tile.  Returns the original position when
 * there is no overlap.
 */
function resolveOverlap(
  x: number, y: number, w: number, h: number,
  tiles: CanvasTile[], excludeId: string,
): { x: number; y: number } {
  if (!hasOverlap(x, y, w, h, tiles, excludeId)) return { x, y };

  const others = tiles.filter((t) => t.id !== excludeId && !t.maximized);
  const candidates: { x: number; y: number; dist: number }[] = [];

  for (const t of others) {
    // Skip tiles that don't actually overlap
    if (x >= t.x + t.width || x + w <= t.x || y >= t.y + t.height || y + h <= t.y)
      continue;
    // 4 push-out positions: snap to each edge of the blocking tile
    candidates.push({ x: t.x + t.width, y, dist: Math.abs(t.x + t.width - x) });
    candidates.push({ x: t.x - w,       y, dist: Math.abs(t.x - w - x) });
    candidates.push({ x, y: t.y + t.height, dist: Math.abs(t.y + t.height - y) });
    candidates.push({ x, y: t.y - h,        dist: Math.abs(t.y - h - y) });
  }

  // Prefer the shortest push
  candidates.sort((a, b) => a.dist - b.dist);

  for (const c of candidates) {
    if (c.x >= 0 && c.y >= 0 && !hasOverlap(c.x, c.y, w, h, tiles, excludeId)) {
      return { x: c.x, y: c.y };
    }
  }

  return { x, y };
}

export function SessionCanvas() {
  const { activeSession, dispatch, isLoading } = useSessions();

  if (isLoading) {
    return <CanvasPlaceholder message="Loading sessions…" />;
  }
  if (!activeSession) {
    return (
      <CanvasPlaceholder message="No session selected. Create one from the sidebar." />
    );
  }
  return <CanvasInner session={activeSession} dispatch={dispatch} />;
}

function CanvasPlaceholder({ message }: { message: string }) {
  return (
    <div className="h-full w-full flex items-center justify-center bg-[hsl(0,0%,7%)] text-muted-foreground/50 text-[12px]">
      {message}
    </div>
  );
}

function CanvasInner({
  session,
  dispatch,
}: {
  session: NonNullable<ReturnType<typeof useSessions>["activeSession"]>;
  dispatch: ReturnType<typeof useSessions>["dispatch"];
}) {
  const activeSession = session;
  const viewportRef = useRef<HTMLDivElement>(null);
  const panStateRef = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(null);
  const [isPanning, setIsPanning] = useState(false);

  const { pan, zoom, snapToGrid, id: sessionId, tiles } = activeSession;

  // --- Pan ---
  const onViewportPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.target !== e.currentTarget) return;
      if (e.button !== 0 && e.button !== 1) return;
      panStateRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        panX: pan.x,
        panY: pan.y,
      };
      setIsPanning(true);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    [pan.x, pan.y],
  );

  const onViewportPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const s = panStateRef.current;
      if (!s) return;
      dispatch({
        type: "SET_PAN",
        sessionId,
        x: s.panX + (e.clientX - s.startX),
        y: s.panY + (e.clientY - s.startY),
      });
    },
    [dispatch, sessionId],
  );

  const onViewportPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (panStateRef.current) {
        panStateRef.current = null;
        setIsPanning(false);
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      }
    },
    [],
  );

  // --- Zoom (Ctrl + wheel) ---
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return; // only zoom with Ctrl
      e.preventDefault();

      const rect = viewport.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      // World point under cursor BEFORE zoom
      const worldX = (mouseX - pan.x) / zoom;
      const worldY = (mouseY - pan.y) / zoom;

      // Apply zoom delta (negative deltaY = zoom in)
      const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
      const newZoom = clamp(zoom * factor, ZOOM_MIN, ZOOM_MAX);

      // Adjust pan so cursor still points at same world coord
      const newPanX = mouseX - worldX * newZoom;
      const newPanY = mouseY - worldY * newZoom;

      dispatch({
        type: "SET_VIEWPORT",
        sessionId,
        pan: { x: newPanX, y: newPanY },
        zoom: newZoom,
      });
    };

    viewport.addEventListener("wheel", handleWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", handleWheel);
  }, [pan.x, pan.y, zoom, dispatch, sessionId]);

  // Toolbar handlers — zoom centered on viewport midpoint
  const zoomBy = useCallback(
    (factor: number) => {
      const viewport = viewportRef.current;
      if (!viewport) return;
      const rect = viewport.getBoundingClientRect();
      const midX = rect.width / 2;
      const midY = rect.height / 2;
      const worldX = (midX - pan.x) / zoom;
      const worldY = (midY - pan.y) / zoom;
      const newZoom = clamp(zoom * factor, ZOOM_MIN, ZOOM_MAX);
      dispatch({
        type: "SET_VIEWPORT",
        sessionId,
        pan: { x: midX - worldX * newZoom, y: midY - worldY * newZoom },
        zoom: newZoom,
      });
    },
    [dispatch, pan.x, pan.y, zoom, sessionId],
  );

  const onZoomIn = useCallback(() => zoomBy(1.2), [zoomBy]);
  const onZoomOut = useCallback(() => zoomBy(1 / 1.2), [zoomBy]);
  const onResetView = useCallback(() => {
    dispatch({
      type: "SET_VIEWPORT",
      sessionId,
      pan: { x: 0, y: 0 },
      zoom: 1,
    });
  }, [dispatch, sessionId]);

  const onArrange = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const rect = viewport.getBoundingClientRect();
    dispatch({
      type: "ARRANGE_TILES",
      sessionId,
      viewportWidth: rect.width,
      viewportHeight: rect.height,
    });
  }, [dispatch, sessionId]);

  useEffect(() => {
    panStateRef.current = null;
    setIsPanning(false);
  }, [sessionId]);

  const gridStep = GRID_SIZE * zoom;
  const dragGrid: [number, number] = snapToGrid ? [GRID_SIZE, GRID_SIZE] : [1, 1];
  const resizeGrid: [number, number] = snapToGrid ? [GRID_SIZE, GRID_SIZE] : [1, 1];

  return (
    <div
      ref={viewportRef}
      onPointerDown={onViewportPointerDown}
      onPointerMove={onViewportPointerMove}
      onPointerUp={onViewportPointerUp}
      onPointerCancel={onViewportPointerUp}
      data-canvas-viewport
      className={`h-full w-full relative overflow-hidden bg-[hsl(0,0%,7%)] ${isPanning ? "cursor-grabbing" : "cursor-grab"}`}
      style={{
        backgroundImage:
          "radial-gradient(circle, rgba(255,255,255,0.06) 1px, transparent 1px)",
        backgroundSize: `${gridStep}px ${gridStep}px`,
        backgroundPosition: `${pan.x}px ${pan.y}px`,
      }}
    >
      <CanvasToolbar session={activeSession} onZoomIn={onZoomIn} onZoomOut={onZoomOut} onResetView={onResetView} onArrange={onArrange} />

      {/* HUD — bottom-right, collapsed by default, expands on hover */}
      <div className="absolute bottom-3 right-3 z-40 group cursor-default">
        <div className="flex items-center rounded-full bg-black/50 backdrop-blur-md border border-white/[0.06]">
          <div className="max-w-0 group-hover:max-w-[280px] overflow-hidden transition-[max-width] duration-200 ease-out">
            <span className="block pl-3 pr-1 whitespace-nowrap text-[10px] font-mono text-muted-foreground/70">
              {Math.round(pan.x)}, {Math.round(pan.y)}
              <span className="text-muted-foreground/30"> · </span>
              {tiles.length} tiles
              <span className="text-muted-foreground/30"> · </span>
              Ctrl+wheel zoom
            </span>
          </div>
          <div className="p-1.5 shrink-0">
            <Info className="h-3.5 w-3.5 text-muted-foreground/60" />
          </div>
        </div>
      </div>

      {/* World — translated + scaled by viewport state.
           Explicit size so Rnd bounds="parent" constrains tiles to x≥0, y≥0. */}
      <div
        className="absolute top-0 left-0"
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
          transformOrigin: "0 0",
          width: 99999,
          height: 99999,
        }}
      >
        {tiles.filter((t) => !t.maximized).map((tile) => (
          <Rnd
            key={`${sessionId}-${tile.id}`}
            position={{ x: tile.x, y: tile.y }}
            size={{ width: tile.width, height: tile.height }}
            minWidth={240}
            minHeight={160}
            scale={zoom}
            dragGrid={dragGrid}
            resizeGrid={resizeGrid}
            bounds="parent"
            dragHandleClassName="tile-header"
            cancel=".tile-no-drag"
            style={{ zIndex: tile.zIndex }}
            onMouseDown={() =>
              dispatch({ type: "FOCUS_TILE", sessionId, tileId: tile.id })
            }
            onDragStop={(_e, d) => {
              const clamped = resolveOverlap(
                Math.max(0, d.x), Math.max(0, d.y),
                tile.width, tile.height, tiles, tile.id,
              );
              dispatch({
                type: "MOVE_TILE",
                sessionId,
                tileId: tile.id,
                x: Math.max(0, clamped.x),
                y: Math.max(0, clamped.y),
              });
            }}
            onResizeStop={(_e, _dir, ref, _delta, position) => {
              const w = ref.offsetWidth;
              const h = ref.offsetHeight;
              // Reject resize if it causes overlap (Rnd snaps back to state)
              if (hasOverlap(position.x, position.y, w, h, tiles, tile.id)) return;
              dispatch({
                type: "RESIZE_TILE",
                sessionId,
                tileId: tile.id,
                width: w,
                height: h,
                x: Math.max(0, position.x),
                y: Math.max(0, position.y),
              });
            }}
          >
            <TileWindow
              type={tile.type}
              title={tile.title}
              isMaximized={false}
              onClose={() =>
                dispatch({ type: "CLOSE_TILE", sessionId, tileId: tile.id })
              }
              onToggleMaximize={() =>
                dispatch({ type: "TOGGLE_MAXIMIZE", sessionId, tileId: tile.id })
              }
            >
              <TileRenderer tile={tile} session={activeSession} />
            </TileWindow>
          </Rnd>
        ))}
      </div>

      {/* Maximized tiles — rendered outside the world, filling viewport */}
      {tiles.filter((t) => t.maximized).map((tile) => (
        <div
          key={`max-${sessionId}-${tile.id}`}
          className="absolute inset-0 z-30 p-2"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <TileWindow
            type={tile.type}
            title={tile.title}
            isMaximized={true}
            onClose={() =>
              dispatch({ type: "CLOSE_TILE", sessionId, tileId: tile.id })
            }
            onToggleMaximize={() =>
              dispatch({ type: "TOGGLE_MAXIMIZE", sessionId, tileId: tile.id })
            }
          >
            <TileRenderer tile={tile} session={activeSession} />
          </TileWindow>
        </div>
      ))}
    </div>
  );
}
