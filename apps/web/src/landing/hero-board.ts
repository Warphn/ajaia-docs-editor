import { updateAttachedLines } from '../drawing/model/arrow-binding';
import { centerOf, combinedBounds, containsPoint, elementBounds } from '../drawing/model/geometry';
import { resizeElements, translateElements } from '../drawing/model/transform';
import { isLine, type Bounds, type DrawingElement } from '../drawing/model/types';

/** The board has a fixed size, so everything on it has a known place. */
export const BOARD_SIZE = { width: 1160, height: 724 };
export const SHEET: Bounds = { x: 640, y: 56, width: 520, height: 900 };
export const SHEET_PADDING = 36;
/** Height of what is written above the drawing. */
export const SHEET_HEADER_HEIGHT = 136;
/** Free space above and below the drawing inside the page. */
export const DRAWING_MARGIN = 20;
const MAX_DRAWING_HEIGHT = 340;
/** Something dropped farther than this from the page's drawing is brought next to it. */
const MAX_GAP = 40;

const DRAWING_LEFT = SHEET.x + SHEET_PADDING;
const DRAWING_TOP = SHEET.y + SHEET_PADDING + SHEET_HEADER_HEIGHT + DRAWING_MARGIN;
const DRAWING_WIDTH = SHEET.width - 2 * SHEET_PADDING;

export interface HeroBoard {
  elements: readonly DrawingElement[];
  /** Elements that belong to the page; the others are on the board around it. */
  pageIds: ReadonlySet<string>;
}

const NO_IDS: ReadonlySet<string> = new Set();

/** An arrow cannot join the page and the board: the end on the other side lets go. */
function releaseCrossingLines(elements: readonly DrawingElement[], pageIds: ReadonlySet<string>): DrawingElement[] {
  return elements.map((element) => {
    if (!isLine(element)) {
      return element;
    }
    const keepOnSameSide = (id: string | null) => (id !== null && pageIds.has(id) === pageIds.has(element.id) ? id : null);
    return { ...element, startId: keepOnSameSide(element.startId), endId: keepOnSameSide(element.endId) };
  });
}

/** Brings what was dropped far from the page's drawing next to it, so it does not open a hole in the text. */
function closeGap(settled: readonly DrawingElement[], added: readonly DrawingElement[]): readonly DrawingElement[] {
  const settledBounds = combinedBounds(settled);
  const addedBounds = combinedBounds(added);
  if (!settledBounds || !addedBounds) {
    return added;
  }
  const gapBelow = addedBounds.y - (settledBounds.y + settledBounds.height);
  const gapAbove = settledBounds.y - (addedBounds.y + addedBounds.height);
  if (gapBelow > MAX_GAP) {
    return translateElements(added, 0, MAX_GAP - gapBelow);
  }
  return gapAbove > MAX_GAP ? translateElements(added, 0, gapAbove - MAX_GAP) : added;
}

/** Centers the drawing in its place in the page, smaller if it does not fit. */
function fitIntoPage(drawing: readonly DrawingElement[]): readonly DrawingElement[] {
  const bounds = combinedBounds(drawing);
  if (!bounds) {
    return drawing;
  }
  const scale = Math.min(1, DRAWING_WIDTH / bounds.width, MAX_DRAWING_HEIGHT / bounds.height);
  const scaled =
    scale < 1
      ? resizeElements(drawing, bounds, { ...bounds, width: bounds.width * scale, height: bounds.height * scale })
      : drawing;
  const scaledBounds = combinedBounds(scaled)!;
  const left = DRAWING_LEFT + (DRAWING_WIDTH - scaledBounds.width) / 2;
  return translateElements(scaled, left - scaledBounds.x, DRAWING_TOP - scaledBounds.y);
}

/**
 * Decides which elements belong to the page after a change, and puts them in their place in it.
 * `droppedIds` were released over the page, even if their center is still outside.
 */
export function arrangeBoard(
  elements: readonly DrawingElement[],
  previousPageIds: ReadonlySet<string>,
  droppedIds: ReadonlySet<string> = NO_IDS,
): HeroBoard {
  const isOnPage = (element: DrawingElement) =>
    droppedIds.has(element.id) || containsPoint(SHEET, centerOf(elementBounds(element)));
  const pageIds = new Set(elements.filter(isOnPage).map(({ id }) => id));
  const separated = updateAttachedLines(releaseCrossingLines(elements, pageIds));
  const pageElements = separated.filter(({ id }) => pageIds.has(id));
  const settled = pageElements.filter(({ id }) => previousPageIds.has(id));
  const added = pageElements.filter(({ id }) => !previousPageIds.has(id));
  const fittedById = new Map(fitIntoPage([...settled, ...closeGap(settled, added)]).map((element) => [element.id, element]));
  return { elements: separated.map((element) => fittedById.get(element.id) ?? element), pageIds };
}

function replaceMoved({ elements }: HeroBoard, movedElements: readonly DrawingElement[]): DrawingElement[] {
  const movedById = new Map(movedElements.map((element) => [element.id, element]));
  return elements.map((element) => movedById.get(element.id) ?? element);
}

/** Moves elements to the page. Arrows left behind stay where they were. */
export function dropOnPage(board: HeroBoard, movedElements: readonly DrawingElement[]): HeroBoard {
  return arrangeBoard(replaceMoved(board, movedElements), board.pageIds, new Set(movedElements.map(({ id }) => id)));
}

/** Moves elements around the board or out of the page. Here too, arrows on the other side stay. */
export function dropOnBoard(board: HeroBoard, movedElements: readonly DrawingElement[]): HeroBoard {
  return arrangeBoard(replaceMoved(board, movedElements), board.pageIds);
}

/** Room the text leaves for the drawing. */
export function drawingSpace({ elements, pageIds }: HeroBoard): number {
  const bounds = combinedBounds(elements.filter(({ id }) => pageIds.has(id)));
  return bounds ? bounds.height + 2 * DRAWING_MARGIN : 0;
}
