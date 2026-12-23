import { isLine, isShape, type Bounds, type DrawingElement, type Point } from './types';

export function roundCoordinate(value: number): number {
  return Math.round(value * 100) / 100;
}

export function centerOf(bounds: Bounds): Point {
  return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
}

export function rotatePoint(point: Point, center: Point, degrees: number): Point {
  if (degrees === 0) {
    return point;
  }
  const radians = (degrees * Math.PI) / 180;
  const deltaX = point.x - center.x;
  const deltaY = point.y - center.y;
  return {
    x: center.x + deltaX * Math.cos(radians) - deltaY * Math.sin(radians),
    y: center.y + deltaX * Math.sin(radians) + deltaY * Math.cos(radians),
  };
}

export function boundsFromPoints(points: readonly Point[]): Bounds {
  const horizontal = points.map((point) => point.x);
  const vertical = points.map((point) => point.y);
  const left = Math.min(...horizontal);
  const top = Math.min(...vertical);
  return { x: left, y: top, width: Math.max(...horizontal) - left, height: Math.max(...vertical) - top };
}

/** Box around the element as it appears, rotation included. */
export function elementBounds(element: DrawingElement): Bounds {
  if (element.angle === 0) {
    return { x: element.x, y: element.y, width: element.width, height: element.height };
  }
  const center = centerOf(element);
  const corners = [
    { x: element.x, y: element.y },
    { x: element.x + element.width, y: element.y },
    { x: element.x + element.width, y: element.y + element.height },
    { x: element.x, y: element.y + element.height },
  ];
  return boundsFromPoints(corners.map((corner) => rotatePoint(corner, center, element.angle)));
}

/** Box around all elements, or null when there are none. */
export function combinedBounds(elements: readonly DrawingElement[]): Bounds | null {
  if (elements.length === 0) {
    return null;
  }
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const element of elements) {
    const bounds = elementBounds(element);
    left = Math.min(left, bounds.x);
    top = Math.min(top, bounds.y);
    right = Math.max(right, bounds.x + bounds.width);
    bottom = Math.max(bottom, bounds.y + bounds.height);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export function containsPoint(bounds: Bounds, point: Point, margin = 0): boolean {
  return (
    point.x >= bounds.x - margin &&
    point.x <= bounds.x + bounds.width + margin &&
    point.y >= bounds.y - margin &&
    point.y <= bounds.y + bounds.height + margin
  );
}

export function containsBounds(outer: Bounds, inner: Bounds): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}

export function distanceToSegment(point: Point, start: Point, end: Point): number {
  const segmentX = end.x - start.x;
  const segmentY = end.y - start.y;
  const squaredLength = segmentX ** 2 + segmentY ** 2;
  const projection =
    squaredLength === 0 ? 0 : ((point.x - start.x) * segmentX + (point.y - start.y) * segmentY) / squaredLength;
  const clamped = Math.min(1, Math.max(0, projection));
  return Math.hypot(point.x - (start.x + clamped * segmentX), point.y - (start.y + clamped * segmentY));
}

function distanceToPolyline(point: Point, vertices: readonly Point[]): number {
  if (vertices.length === 1) {
    return distanceToSegment(point, vertices[0]!, vertices[0]!);
  }
  let shortest = Infinity;
  for (let vertexIndex = 1; vertexIndex < vertices.length; vertexIndex += 1) {
    shortest = Math.min(shortest, distanceToSegment(point, vertices[vertexIndex - 1]!, vertices[vertexIndex]!));
  }
  return shortest;
}

const ELLIPSE_OUTLINE_SEGMENTS = 48;

/** Closed outline of a box-like element, before rotation. */
function outlineVertices(element: DrawingElement): Point[] {
  const { x, y, width, height } = element;
  if (element.type === 'diamond') {
    return [
      { x: x + width / 2, y },
      { x: x + width, y: y + height / 2 },
      { x: x + width / 2, y: y + height },
      { x, y: y + height / 2 },
      { x: x + width / 2, y },
    ];
  }
  if (element.type === 'ellipse') {
    return Array.from({ length: ELLIPSE_OUTLINE_SEGMENTS + 1 }, (_, segmentIndex) => {
      const radians = (segmentIndex / ELLIPSE_OUTLINE_SEGMENTS) * 2 * Math.PI;
      return { x: x + (width / 2) * (1 + Math.cos(radians)), y: y + (height / 2) * (1 + Math.sin(radians)) };
    });
  }
  return [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + height },
    { x, y: y + height },
    { x, y },
  ];
}

function isInside(element: DrawingElement, point: Point): boolean {
  if (!containsPoint(element, point)) {
    return false;
  }
  const center = centerOf(element);
  const horizontalRatio = Math.abs(point.x - center.x) / (element.width / 2 || 1);
  const verticalRatio = Math.abs(point.y - center.y) / (element.height / 2 || 1);
  if (element.type === 'diamond') {
    return horizontalRatio + verticalRatio <= 1;
  }
  if (element.type === 'ellipse') {
    return horizontalRatio ** 2 + verticalRatio ** 2 <= 1;
  }
  return true;
}

/** Whether the pointer touches something visible: a stroke, a filled area or a text. */
export function touchesElement(element: DrawingElement, point: Point, tolerance: number): boolean {
  const localPoint = rotatePoint(point, centerOf(element), -element.angle);
  const reach = tolerance + element.strokeWidth / 2;
  if (!containsPoint(element, localPoint, reach)) {
    return false;
  }
  if (isLine(element) || element.type === 'pencil') {
    const vertices = element.points.map(([pointX, pointY]) => ({ x: element.x + pointX, y: element.y + pointY }));
    return distanceToPolyline(localPoint, vertices) <= reach;
  }
  if (isShape(element) && element.fill === 'none' && !element.label) {
    return distanceToPolyline(localPoint, outlineVertices(element)) <= reach;
  }
  return isInside(element, localPoint) || distanceToPolyline(localPoint, outlineVertices(element)) <= reach;
}

/**
 * Topmost element under the pointer. Anything visible wins over the empty inside of an unfilled shape,
 * so a large outline drawn around other elements does not block access to them.
 */
export function elementAtPoint(
  elements: readonly DrawingElement[],
  point: Point,
  tolerance: number,
): DrawingElement | null {
  const touched = elements.findLast((element) => touchesElement(element, point, tolerance));
  const surrounding = () =>
    elements.findLast(
      (element) => isShape(element) && isInside(element, rotatePoint(point, centerOf(element), -element.angle)),
    );
  return touched ?? surrounding() ?? null;
}

/** Elements completely inside the selection rectangle. */
export function elementsInArea(elements: readonly DrawingElement[], area: Bounds): DrawingElement[] {
  return elements.filter((element) => containsBounds(area, elementBounds(element)));
}

/** Normalizes a rectangle dragged in any direction. */
export function boundsBetween(start: Point, end: Point): Bounds {
  return boundsFromPoints([start, end]);
}
