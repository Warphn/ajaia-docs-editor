import { duplicateElements } from './model/create-element';
import { centerOf, combinedBounds } from './model/geometry';
import { translateElements } from './model/transform';
import type { DrawingElement, Point } from './model/types';

/** Offset of each paste, so the copy does not hide the original. */
const PASTE_OFFSET = 16;
let copiedElements: readonly DrawingElement[] = [];
let sourceSurfaceId: string | null = null;

/** Kept in memory: enough to copy between the canvas, document blocks and other documents in this tab. */
export function copyElements(elements: readonly DrawingElement[], surfaceId: string) {
  copiedElements = elements;
  sourceSurfaceId = surfaceId;
}

/**
 * Copies for the surface asking for them. Each surface has its own coordinates, so elements from another
 * one land where the person last pressed instead of at a position that means something else here.
 */
export function pasteElements(surfaceId: string, lastPressedAt: Point | null): DrawingElement[] {
  const bounds = combinedBounds(copiedElements);
  if (!bounds) {
    return [];
  }
  const center = centerOf(bounds);
  const offset =
    surfaceId === sourceSurfaceId || !lastPressedAt
      ? { x: PASTE_OFFSET, y: PASTE_OFFSET }
      : { x: lastPressedAt.x - center.x, y: lastPressedAt.y - center.y };
  const pastedElements = translateElements(duplicateElements(copiedElements), offset.x, offset.y);
  // The next paste lands further away instead of on top of this one.
  copyElements(pastedElements, surfaceId);
  return pastedElements;
}
