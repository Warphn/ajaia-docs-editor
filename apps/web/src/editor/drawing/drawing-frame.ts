import type { Point } from '../../drawing/model/types';

/** Side, in drawing units, of the invisible square that marks a drawing's origin and scale on screen. */
export const ORIGIN_MARKER_SIZE = 100;

/** Where a drawing's coordinates start on screen, and how large its unit is. */
export interface DrawingFrame {
  left: number;
  top: number;
  scale: number;
}

/** Read from the DOM: it already accounts for the canvas zoom and for drawings shrunk to fit the page. */
export function drawingFrameIn(container: Element | null): DrawingFrame | null {
  const marker = container?.querySelector('[data-drawing-origin]');
  if (!marker) {
    return null;
  }
  const { left, top, width } = marker.getBoundingClientRect();
  return { left, top, scale: width / ORIGIN_MARKER_SIZE || 1 };
}

export function clientToDrawing(clientX: number, clientY: number, frame: DrawingFrame): Point {
  return { x: (clientX - frame.left) / frame.scale, y: (clientY - frame.top) / frame.scale };
}
