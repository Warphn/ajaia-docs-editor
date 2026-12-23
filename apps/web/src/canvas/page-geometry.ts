import type { Point } from '../drawing/model/types';
import { PAGE_WIDTH_PX } from '../editor/page-format';

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;

/** What part of the canvas is on screen: screen = (canvas + scroll) × zoom. */
export interface CanvasViewport {
  scrollX: number;
  scrollY: number;
  zoom: number;
}

/** Where the page sits on a fresh canvas, and where "Reset position" puts it back. */
export const PAGE_ORIGIN: Point = { x: 0, y: 0 };
/** Width of the A4 sheet on the canvas, in canvas units (CSS pixels at zoom 1). */
export const PAGE_WIDTH = PAGE_WIDTH_PX;
/** Space kept above the page after a reset. */
const RESET_TOP_MARGIN = 32;

/** Canvas coordinates of a point inside the workspace. */
export function screenToCanvas(screenPoint: Point, viewport: CanvasViewport): Point {
  return { x: screenPoint.x / viewport.zoom - viewport.scrollX, y: screenPoint.y / viewport.zoom - viewport.scrollY };
}

export function canvasToScreen(canvasPoint: Point, viewport: CanvasViewport): Point {
  return { x: (canvasPoint.x + viewport.scrollX) * viewport.zoom, y: (canvasPoint.y + viewport.scrollY) * viewport.zoom };
}

/** Changes the zoom keeping the canvas point under `anchor` in the same place on screen. */
export function zoomAround(viewport: CanvasViewport, anchor: Point, nextZoom: number): CanvasViewport {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom));
  const fixedPoint = screenToCanvas(anchor, viewport);
  return { zoom, scrollX: anchor.x / zoom - fixedPoint.x, scrollY: anchor.y / zoom - fixedPoint.y };
}

/** Two fingers moved: what was between them stays between them, scaled by how far apart they are. */
export function pinchViewport(
  viewport: CanvasViewport,
  previous: readonly [Point, Point],
  next: readonly [Point, Point],
): CanvasViewport {
  const middleOf = ([first, second]: readonly [Point, Point]) => ({
    x: (first.x + second.x) / 2,
    y: (first.y + second.y) / 2,
  });
  const distanceOf = ([first, second]: readonly [Point, Point]) => Math.hypot(first.x - second.x, first.y - second.y);
  const scale = distanceOf(next) / (distanceOf(previous) || 1);
  const previousMiddle = middleOf(previous);
  const nextMiddle = middleOf(next);
  const zoomed = zoomAround(viewport, previousMiddle, viewport.zoom * scale);
  return {
    ...zoomed,
    scrollX: zoomed.scrollX + (nextMiddle.x - previousMiddle.x) / zoomed.zoom,
    scrollY: zoomed.scrollY + (nextMiddle.y - previousMiddle.y) / zoomed.zoom,
  };
}

/** Converts a pointer movement on screen into a page movement on the canvas (zoom-aware). */
export function movePage(pagePosition: Point, screenDelta: Point, zoom: number): Point {
  return {
    x: pagePosition.x + screenDelta.x / zoom,
    y: pagePosition.y + screenDelta.y / zoom,
  };
}

/** Viewport (zoom 1) that shows the page horizontally centered near the top of the workspace. */
export function viewportCenteredOnPage(pagePosition: Point, workspaceWidth: number): CanvasViewport {
  return {
    scrollX: workspaceWidth / 2 - (pagePosition.x + PAGE_WIDTH / 2),
    scrollY: RESET_TOP_MARGIN - pagePosition.y,
    zoom: 1,
  };
}

/** Moves the dotted background together with the canvas so the page and drawings feel anchored to it. */
export function gridBackgroundStyle(viewport: CanvasViewport, gridSize = 20) {
  const scaledGrid = gridSize * viewport.zoom;
  return {
    backgroundSize: `${scaledGrid}px ${scaledGrid}px`,
    backgroundPosition: `${viewport.scrollX * viewport.zoom}px ${viewport.scrollY * viewport.zoom}px`,
  };
}
