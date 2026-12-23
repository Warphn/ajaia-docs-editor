import { useCallback, useRef, useState } from 'react';
import type { Point } from '../drawing/model/types';
import { canvasToScreen, gridBackgroundStyle, pinchViewport, screenToCanvas, zoomAround, type CanvasViewport } from './page-geometry';

/** Largest wheel step taken into account: a mouse notch should not zoom ten times more than a pinch. */
const MAX_ZOOM_STEP = 40;
const ZOOM_SENSITIVITY = 0.008;

/**
 * Pan and zoom of the canvas. Page and drawings are children of one layer, moved by a single CSS
 * transform written straight to the DOM: scrolling renders nothing in React, and they cannot drift apart.
 */
export function useViewport() {
  const workspaceRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<CanvasViewport>({ scrollX: 0, scrollY: 0, zoom: 1 });
  // Only the zoom is React state: handles and the zoom label depend on it.
  const [zoom, setZoom] = useState(1);

  const setViewport = useCallback((viewport: CanvasViewport) => {
    viewportRef.current = viewport;
    const origin = canvasToScreen({ x: 0, y: 0 }, viewport);
    if (worldRef.current) {
      // Whole pixels keep the text sharp.
      worldRef.current.style.transform = `translate(${Math.round(origin.x)}px, ${Math.round(origin.y)}px) scale(${viewport.zoom})`;
    }
    if (workspaceRef.current) {
      Object.assign(workspaceRef.current.style, gridBackgroundStyle(viewport));
    }
    setZoom(viewport.zoom);
  }, []);

  const toWorkspacePoint = useCallback((clientX: number, clientY: number): Point => {
    const bounds = workspaceRef.current?.getBoundingClientRect();
    return { x: clientX - (bounds?.left ?? 0), y: clientY - (bounds?.top ?? 0) };
  }, []);

  const toCanvasPoint = useCallback(
    (clientX: number, clientY: number) => screenToCanvas(toWorkspacePoint(clientX, clientY), viewportRef.current),
    [toWorkspacePoint],
  );

  const toClientPoint = useCallback((canvasPoint: Point) => {
    const bounds = workspaceRef.current?.getBoundingClientRect();
    const screenPoint = canvasToScreen(canvasPoint, viewportRef.current);
    return { clientX: screenPoint.x + (bounds?.left ?? 0), clientY: screenPoint.y + (bounds?.top ?? 0) };
  }, []);

  /** Moves the view by a distance in screen pixels. */
  const panBy = useCallback(
    (deltaX: number, deltaY: number) => {
      const viewport = viewportRef.current;
      setViewport({
        ...viewport,
        scrollX: viewport.scrollX + deltaX / viewport.zoom,
        scrollY: viewport.scrollY + deltaY / viewport.zoom,
      });
    },
    [setViewport],
  );

  /** Zooms towards the middle of the workspace. */
  const zoomTo = useCallback(
    (nextZoom: number) => {
      const { clientWidth = 0, clientHeight = 0 } = workspaceRef.current ?? {};
      setViewport(zoomAround(viewportRef.current, { x: clientWidth / 2, y: clientHeight / 2 }, nextZoom));
    },
    [setViewport],
  );

  /** Wheel and trackpad: scroll to pan, Ctrl/Cmd + scroll or pinch to zoom under the pointer. */
  const navigateWithWheel = useCallback(
    (event: WheelEvent) => {
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) {
        const step = Math.min(MAX_ZOOM_STEP, Math.max(-MAX_ZOOM_STEP, event.deltaY));
        const nextZoom = viewportRef.current.zoom * Math.exp(-step * ZOOM_SENSITIVITY);
        setViewport(zoomAround(viewportRef.current, toWorkspacePoint(event.clientX, event.clientY), nextZoom));
        return;
      }
      // Browsers on macOS already swap the axes when Shift is pressed; the others report deltaY.
      const isHorizontalWheel = event.shiftKey && event.deltaX === 0;
      panBy(isHorizontalWheel ? -event.deltaY : -event.deltaX, isHorizontalWheel ? 0 : -event.deltaY);
    },
    [panBy, setViewport, toWorkspacePoint],
  );

  /** Two fingers moved between these positions, in window coordinates. */
  const pinch = useCallback(
    (previous: readonly [Point, Point], next: readonly [Point, Point]) => {
      const toWorkspacePair = ([first, second]: readonly [Point, Point]) =>
        [toWorkspacePoint(first.x, first.y), toWorkspacePoint(second.x, second.y)] as const;
      setViewport(pinchViewport(viewportRef.current, toWorkspacePair(previous), toWorkspacePair(next)));
    },
    [setViewport, toWorkspacePoint],
  );

  return {
    workspaceRef,
    worldRef,
    viewportRef,
    zoom,
    setViewport,
    toCanvasPoint,
    toClientPoint,
    panBy,
    zoomTo,
    navigateWithWheel,
    pinch,
  };
}
