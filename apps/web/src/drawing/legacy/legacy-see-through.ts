import { containsBounds, elementBounds } from '../model/geometry';
import type { Bounds, DrawingElement } from '../model/types';
import { alphaOf } from './legacy-colors';
import { readNumber, readString, type LegacyRecord } from './legacy-values';

/** Below this opacity, what is behind an element was meant to be seen through it. */
const SOLID_OPACITY = 0.8;
const SEE_THROUGH_FILLS = new Set(['hachure', 'cross-hatch', 'zigzag']);

function isSeeThrough(element: DrawingElement, record: LegacyRecord): boolean {
  const opacity = readNumber(record.opacity, 100) / 100;
  if (element.type === 'pencil') {
    return opacity * alphaOf(record.strokeColor) < SOLID_OPACITY;
  }
  if (element.type === 'image') {
    return opacity < SOLID_OPACITY;
  }
  return (
    element.fill !== 'none' &&
    (opacity * alphaOf(record.backgroundColor) < SOLID_OPACITY || SEE_THROUGH_FILLS.has(readString(record.fillStyle)))
  );
}

const overlaps = (first: Bounds, second: Bounds) =>
  first.x < second.x + second.width &&
  second.x < first.x + first.width &&
  first.y < second.y + second.height &&
  second.y < first.y + first.height;

/**
 * Our colors are always solid, so an element that used to show what was behind it would now hide it.
 * It goes right behind the first thing it covers, but stays above anything that surrounds it.
 */
export function placeSeeThroughElements(
  elements: readonly DrawingElement[],
  recordsById: ReadonlyMap<string, LegacyRecord>,
): DrawingElement[] {
  const placedElements: DrawingElement[] = [];
  for (const element of elements) {
    const bounds = elementBounds(element);
    const isCovered = (other: DrawingElement) => {
      const otherBounds = elementBounds(other);
      return overlaps(bounds, otherBounds) && !containsBounds(otherBounds, bounds);
    };
    const coveredIndex = isSeeThrough(element, recordsById.get(element.id) ?? {})
      ? placedElements.findIndex(isCovered)
      : -1;
    placedElements.splice(coveredIndex === -1 ? placedElements.length : coveredIndex, 0, element);
  }
  return placedElements;
}
