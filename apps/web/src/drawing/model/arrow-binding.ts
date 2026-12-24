import { centerOf, elementBounds, rotatePoint, roundCoordinate, touchesElement, containsPoint } from './geometry';
import { withAbsolutePoints } from './transform';
import { isLine, type DrawingElement, type LineElement, type Point } from './types';

/** Space left between an attached arrow and the outline it points to. */
export const BINDING_GAP = 6;
const COORDINATE_TOLERANCE = 0.02;

export function canHoldArrows(element: DrawingElement): boolean {
  return !isLine(element) && element.type !== 'pencil';
}

/** Whether an arrow end dropped at this point would attach to the element. */
export function isBindingPoint(element: DrawingElement, point: Point, tolerance: number): boolean {
  return (
    canHoldArrows(element) &&
    (containsPoint(elementBounds(element), point) || touchesElement(element, point, tolerance))
  );
}

/**
 * Topmost element each end of a line attaches to. An element under both ends is a frame around the
 * line, not something it points to: attaching would throw the end out to the frame's border.
 */
export function bindingTargetsOf(
  elements: readonly DrawingElement[],
  { start, end }: { start: Point; end: Point },
  tolerance: number,
): Pick<LineElement, 'startId' | 'endId'> {
  let startId: string | null = null;
  let endId: string | null = null;
  // From back to front, so the topmost one stays.
  for (const element of elements) {
    const isUnderStart = isBindingPoint(element, start, tolerance);
    const isUnderEnd = isBindingPoint(element, end, tolerance);
    if (isUnderStart && !isUnderEnd) {
      startId = element.id;
    } else if (isUnderEnd && !isUnderStart) {
      endId = element.id;
    }
  }
  return { startId, endId };
}

/** Where the line from the element's center towards `target` leaves the element, plus the gap. */
export function outlinePointTowards(element: DrawingElement, target: Point): Point {
  const center = centerOf(element);
  const localTarget = rotatePoint(target, center, -element.angle);
  const deltaX = localTarget.x - center.x;
  const deltaY = localTarget.y - center.y;
  const distance = Math.hypot(deltaX, deltaY);
  if (distance === 0) {
    return center;
  }
  const horizontalRatio = Math.abs(deltaX) / (element.width / 2 || 1);
  const verticalRatio = Math.abs(deltaY) / (element.height / 2 || 1);
  let reach = Math.max(horizontalRatio, verticalRatio);
  if (element.type === 'ellipse' || element.type === 'cloud') {
    reach = Math.hypot(horizontalRatio, verticalRatio);
  } else if (element.type === 'diamond') {
    reach = horizontalRatio + verticalRatio;
  }
  const scale = 1 / reach + BINDING_GAP / distance;
  return rotatePoint({ x: center.x + deltaX * scale, y: center.y + deltaY * scale }, center, element.angle);
}

function linePointsOnCanvas(line: LineElement): Point[] {
  return line.points.map(([pointX, pointY]) => ({ x: line.x + pointX, y: line.y + pointY }));
}

/** Recomputes the attached ends of a line. Returns the same object when nothing moved. */
export function attachLine(line: LineElement, elementsById: ReadonlyMap<string, DrawingElement>): LineElement {
  const startElement = line.startId === null ? undefined : elementsById.get(line.startId);
  const endElement = line.endId === null ? undefined : elementsById.get(line.endId);
  if (!startElement && !endElement) {
    return line;
  }
  const points = linePointsOnCanvas(line);
  const lastIndex = points.length - 1;
  const isStraight = points.length === 2;
  // With both ends attached, a straight line aims from center to center; otherwise at the next vertex.
  const startAim = isStraight && endElement ? centerOf(endElement) : points[1]!;
  const endAim = isStraight && startElement ? centerOf(startElement) : points[lastIndex - 1]!;
  const attachedPoints = [...points];
  if (startElement) {
    attachedPoints[0] = outlinePointTowards(startElement, startAim);
  }
  if (endElement) {
    attachedPoints[lastIndex] = outlinePointTowards(endElement, endAim);
  }
  const hasMoved = attachedPoints.some(
    (point, pointIndex) =>
      Math.abs(roundCoordinate(point.x) - points[pointIndex]!.x) > COORDINATE_TOLERANCE ||
      Math.abs(roundCoordinate(point.y) - points[pointIndex]!.y) > COORDINATE_TOLERANCE,
  );
  return hasMoved ? withAbsolutePoints(line, attachedPoints) : line;
}

/**
 * Keeps every attached line touching its shapes and frees the ends whose shape is gone (deleted, or
 * moved to another surface). Untouched elements keep their reference, so they do not render again.
 */
export function updateAttachedLines(elements: readonly DrawingElement[]): readonly DrawingElement[] {
  const elementsById = new Map(elements.map((element) => [element.id, element]));
  let hasChanges = false;
  const updatedElements = elements.map((element) => {
    if (!isLine(element) || (element.startId === null && element.endId === null)) {
      return element;
    }
    const startId = element.startId !== null && elementsById.has(element.startId) ? element.startId : null;
    const endId = element.endId !== null && elementsById.has(element.endId) ? element.endId : null;
    const released = startId === element.startId && endId === element.endId ? element : { ...element, startId, endId };
    const attached = attachLine(released, elementsById);
    hasChanges ||= attached !== element;
    return attached;
  });
  return hasChanges ? updatedElements : elements;
}
