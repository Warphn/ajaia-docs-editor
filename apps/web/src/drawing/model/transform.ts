import { boundsFromPoints, combinedBounds, roundCoordinate } from './geometry';
import { layoutLabel, measureTextBlock } from './text-layout';
import { isLine, isShape, type Bounds, type DrawingElement, type LineElement, type Point } from './types';

/** Smallest side a resize can produce, so elements never collapse or flip. */
export const MIN_ELEMENT_SIZE = 8;
export const MIN_FONT_SIZE = 8;
export const MAX_FONT_SIZE = 200;

export type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
export const CORNER_HANDLES: readonly ResizeHandle[] = ['nw', 'ne', 'se', 'sw'];
export const ALL_HANDLES: readonly ResizeHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

export function translateElement<Element extends DrawingElement>(element: Element, deltaX: number, deltaY: number): Element {
  return { ...element, x: roundCoordinate(element.x + deltaX), y: roundCoordinate(element.y + deltaY) };
}

export function translateElements(elements: readonly DrawingElement[], deltaX: number, deltaY: number): DrawingElement[] {
  return elements.map((element) => translateElement(element, deltaX, deltaY));
}

/** Rebuilds a line from canvas points, keeping its box and relative points in agreement. */
export function withAbsolutePoints(line: LineElement, points: readonly Point[]): LineElement {
  const bounds = boundsFromPoints(points);
  return {
    ...line,
    x: roundCoordinate(bounds.x),
    y: roundCoordinate(bounds.y),
    width: roundCoordinate(bounds.width),
    height: roundCoordinate(bounds.height),
    points: points.map((point) => [roundCoordinate(point.x - bounds.x), roundCoordinate(point.y - bounds.y)] as const),
  };
}

/** Text, pictures and rotated elements would be distorted by an uneven resize. */
export function keepsProportions(elements: readonly DrawingElement[]): boolean {
  return elements.some((element) => element.type === 'text' || element.type === 'image' || element.angle !== 0);
}

/** New selection box after dragging a handle to `pointer`. The opposite side stays in place. */
export function resizeBounds(
  bounds: Bounds,
  handle: ResizeHandle,
  pointer: Point,
  shouldKeepProportions: boolean,
): Bounds {
  const movesLeft = handle.includes('w');
  const movesRight = handle.includes('e');
  const movesTop = handle.includes('n');
  const movesBottom = handle.includes('s');
  const right = bounds.x + bounds.width;
  const bottom = bounds.y + bounds.height;
  let width = bounds.width;
  let height = bounds.height;
  if (movesLeft || movesRight) {
    width = Math.max(MIN_ELEMENT_SIZE, movesLeft ? right - pointer.x : pointer.x - bounds.x);
  }
  if (movesTop || movesBottom) {
    height = Math.max(MIN_ELEMENT_SIZE, movesTop ? bottom - pointer.y : pointer.y - bounds.y);
  }
  if (shouldKeepProportions && bounds.width > 0 && bounds.height > 0) {
    const horizontalScale = width / bounds.width;
    const verticalScale = height / bounds.height;
    const isCorner = (movesLeft || movesRight) && (movesTop || movesBottom);
    const scale = isCorner
      ? Math.max(horizontalScale, verticalScale)
      : movesLeft || movesRight
        ? horizontalScale
        : verticalScale;
    width = bounds.width * scale;
    height = bounds.height * scale;
  }
  return { x: movesLeft ? right - width : bounds.x, y: movesTop ? bottom - height : bounds.y, width, height };
}

/** Fits elements from one box into another, scaling points and font sizes with them. */
export function resizeElements(elements: readonly DrawingElement[], from: Bounds, to: Bounds): DrawingElement[] {
  // A straight horizontal or vertical line has no height or width to scale.
  const horizontalScale = from.width === 0 ? 1 : to.width / from.width;
  const verticalScale = from.height === 0 ? 1 : to.height / from.height;
  const uniformScale = Math.min(horizontalScale, verticalScale);

  return elements.map((element) => {
    const placed = {
      x: roundCoordinate(to.x + (element.x - from.x) * horizontalScale),
      y: roundCoordinate(to.y + (element.y - from.y) * verticalScale),
      width: roundCoordinate(element.width * horizontalScale),
      height: roundCoordinate(element.height * verticalScale),
    };
    if (element.type === 'text') {
      const fontSize = clampFontSize(element.fontSize * uniformScale);
      return { ...element, ...placed, fontSize, ...measureTextBlock(element.text, { ...element, fontSize }) };
    }
    if (isLine(element)) {
      const points = element.points.map(
        ([pointX, pointY]) =>
          [roundCoordinate(pointX * horizontalScale), roundCoordinate(pointY * verticalScale)] as const,
      );
      return { ...element, ...placed, points };
    }
    if (element.type === 'pencil') {
      const points = element.points.map(
        ([pointX, pointY, pressure]) =>
          [roundCoordinate(pointX * horizontalScale), roundCoordinate(pointY * verticalScale), pressure] as const,
      );
      return { ...element, ...placed, points };
    }
    const resized = { ...element, ...placed };
    return isShape(resized) ? growToFitLabel(resized) : resized;
  });
}

export function clampFontSize(fontSize: number): number {
  return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(fontSize * 10) / 10));
}

/** A label is never cut: the shape gets taller when its text needs more lines. */
export function growToFitLabel<Element extends DrawingElement>(element: Element): Element {
  if (!isShape(element) || !element.label) {
    return element;
  }
  const { requiredHeight } = layoutLabel(element);
  return requiredHeight > element.height ? { ...element, height: roundCoordinate(requiredHeight) } : element;
}

/** Moves the drawing so its top-left corner is at (0, 0), as stored in document blocks. */
export function normalizeOrigin(elements: readonly DrawingElement[]): { elements: readonly DrawingElement[]; offset: Point } {
  const bounds = combinedBounds(elements);
  if (!bounds || (bounds.x === 0 && bounds.y === 0)) {
    return { elements, offset: { x: 0, y: 0 } };
  }
  return { elements: translateElements(elements, -bounds.x, -bounds.y), offset: { x: bounds.x, y: bounds.y } };
}
