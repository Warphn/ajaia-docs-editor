import { updateAttachedLines } from './arrow-binding';
import { translateElement } from './transform';
import { isLine, type DrawingElement } from './types';

/**
 * Moves some elements. Lines attached to them follow; a line dragged away on its own lets go of the
 * shapes that stayed behind.
 */
export function moveElements(
  elements: readonly DrawingElement[],
  movedIds: ReadonlySet<string>,
  deltaX: number,
  deltaY: number,
): readonly DrawingElement[] {
  const movedElements = elements.map((element) => {
    if (!movedIds.has(element.id)) {
      return element;
    }
    const moved = translateElement(element, deltaX, deltaY);
    if (!isLine(moved)) {
      return moved;
    }
    return {
      ...moved,
      startId: moved.startId !== null && movedIds.has(moved.startId) ? moved.startId : null,
      endId: moved.endId !== null && movedIds.has(moved.endId) ? moved.endId : null,
    };
  });
  return updateAttachedLines(movedElements);
}

/** Whether moving these elements also reshapes lines that stay in place. */
export function hasFollowingLines(elements: readonly DrawingElement[], movedIds: ReadonlySet<string>): boolean {
  return elements.some(
    (element) =>
      isLine(element) &&
      !movedIds.has(element.id) &&
      ((element.startId !== null && movedIds.has(element.startId)) ||
        (element.endId !== null && movedIds.has(element.endId))),
  );
}
