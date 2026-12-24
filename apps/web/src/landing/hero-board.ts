import { updateAttachedLines } from '../drawing/model/arrow-binding';
import { centerOf, combinedBounds, containsPoint, elementBounds } from '../drawing/model/geometry';
import { layoutLabel } from '../drawing/model/text-layout';
import { clampFontSize, MIN_FONT_SIZE, resizeElements, translateElements } from '../drawing/model/transform';
import { isLine, isShape, type Bounds, type DrawingElement, type LineElement, type ShapeElement } from '../drawing/model/types';

/** The board has a fixed size, so everything on it has a known place. */
export const BOARD_SIZE = { width: 1160, height: 724 };
export const SHEET: Bounds = { x: 640, y: 56, width: 520, height: 900 };
export const SHEET_PADDING = 36;
/** Height of what is written above the drawing. */
export const SHEET_HEADER_HEIGHT = 136;
/** Free space above and below the drawing inside the page. */
export const DRAWING_MARGIN = 20;
const MAX_DRAWING_HEIGHT = 400;
/** Something dropped farther than this from the page's drawing is brought next to it. */
const MAX_GAP = 40;

const DRAWING_LEFT = SHEET.x + SHEET_PADDING;
const DRAWING_TOP = SHEET.y + SHEET_PADDING + SHEET_HEADER_HEIGHT + DRAWING_MARGIN;
const DRAWING_WIDTH = SHEET.width - 2 * SHEET_PADDING;

type LineLink = Pick<LineElement, 'startId' | 'endId'>;

export interface HeroBoard {
  elements: readonly DrawingElement[];
  /** Elements that belong to the page; the others are on the board around it. */
  pageIds: ReadonlySet<string>;
  /** What each line joins, remembered while its shapes are on different sides. */
  links: ReadonlyMap<string, LineLink>;
}

const NO_IDS: ReadonlySet<string> = new Set();

/** A board with everything outside the page. */
export function createHeroBoard(elements: readonly DrawingElement[]): HeroBoard {
  return { elements, pageIds: NO_IDS, links: linksOf(elements, new Map(), NO_IDS) };
}

/** Moving a line by itself decides what it joins; otherwise it keeps joining the same shapes. */
function linksOf(
  elements: readonly DrawingElement[],
  previousLinks: HeroBoard['links'],
  changedIds: ReadonlySet<string>,
): HeroBoard['links'] {
  return new Map(
    elements.filter(isLine).map((line) => {
      const previous = previousLinks.get(line.id);
      const isChanged = (id: string | null) => id !== null && changedIds.has(id);
      const movedAlone = changedIds.has(line.id) && !isChanged(previous?.startId ?? null) && !isChanged(previous?.endId ?? null);
      return [line.id, previous && !movedAlone ? previous : { startId: line.startId, endId: line.endId }];
    }),
  );
}

/** A line whose two shapes are on the same side goes with them. */
function bringLinkedLines(elements: readonly DrawingElement[], pageIds: ReadonlySet<string>, links: HeroBoard['links']) {
  const existingIds = new Set(elements.map(({ id }) => id));
  const withLines = new Set(pageIds);
  for (const [lineId, { startId, endId }] of links) {
    if (startId === null || endId === null || !existingIds.has(startId) || !existingIds.has(endId)) {
      continue;
    }
    if (pageIds.has(startId) && pageIds.has(endId)) {
      withLines.add(lineId);
    } else if (!pageIds.has(startId) && !pageIds.has(endId)) {
      withLines.delete(lineId);
    }
  }
  return withLines;
}

/** An arrow cannot join the page and the board: it only holds the shapes on its own side. */
function attachOnSameSide(
  elements: readonly DrawingElement[],
  pageIds: ReadonlySet<string>,
  links: HeroBoard['links'],
): readonly DrawingElement[] {
  const attached = elements.map((element) => {
    if (!isLine(element)) {
      return element;
    }
    const { startId, endId } = links.get(element.id)!;
    const onSameSide = (id: string | null) => (id !== null && pageIds.has(id) === pageIds.has(element.id) ? id : null);
    return { ...element, startId: onSameSide(startId), endId: onSameSide(endId) };
  });
  return updateAttachedLines(attached);
}

/** The largest font up to the scaled one that keeps the label on the same lines, so no word is broken. */
function scaledFontSize(shape: ShapeElement, scale: number): number {
  const lineCount = layoutLabel(shape).lines.length;
  const scaledShape = { ...shape, width: shape.width * scale, height: shape.height * scale };
  let fontSize = clampFontSize(shape.fontSize * scale);
  while (fontSize > MIN_FONT_SIZE && layoutLabel({ ...scaledShape, fontSize }).lines.length > lineCount) {
    fontSize = clampFontSize(fontSize - 0.5);
  }
  return fontSize;
}

/** Makes a drawing smaller, with its labels, when it is larger than its place in the page. */
function shrinkToFit(drawing: readonly DrawingElement[]): readonly DrawingElement[] {
  const bounds = combinedBounds(drawing);
  const scale = bounds ? Math.min(1, DRAWING_WIDTH / bounds.width, MAX_DRAWING_HEIGHT / bounds.height) : 1;
  if (!bounds || scale === 1) {
    return drawing;
  }
  const withSmallerLabels = drawing.map((element) =>
    isShape(element) ? { ...element, fontSize: scaledFontSize(element, scale) } : element,
  );
  return resizeElements(withSmallerLabels, bounds, { ...bounds, width: bounds.width * scale, height: bounds.height * scale });
}

/** Moves a drawing sideways, only as much as needed to be between the margins of the page. */
function keepInsideMargins(drawing: readonly DrawingElement[]): readonly DrawingElement[] {
  const bounds = combinedBounds(drawing);
  if (!bounds) {
    return drawing;
  }
  const lastLeft = DRAWING_LEFT + DRAWING_WIDTH - bounds.width;
  return translateElements(drawing, Math.max(DRAWING_LEFT, Math.min(lastLeft, bounds.x)) - bounds.x, 0);
}

/** Brings what was dropped far from the page's drawing next to it, so it does not open a hole in the text. */
function closeGap(settled: readonly DrawingElement[], placed: readonly DrawingElement[]): readonly DrawingElement[] {
  const settledBounds = combinedBounds(settled);
  const placedBounds = combinedBounds(placed);
  if (!settledBounds || !placedBounds) {
    return placed;
  }
  const gapBelow = placedBounds.y - (settledBounds.y + settledBounds.height);
  const gapAbove = settledBounds.y - (placedBounds.y + placedBounds.height);
  if (gapBelow > MAX_GAP) {
    return translateElements(placed, 0, MAX_GAP - gapBelow);
  }
  return gapAbove > MAX_GAP ? translateElements(placed, 0, gapAbove - MAX_GAP) : placed;
}

/** The drawing starts right below the text above it. */
function moveToTop(drawing: readonly DrawingElement[]): readonly DrawingElement[] {
  const bounds = combinedBounds(drawing);
  return bounds ? translateElements(drawing, 0, DRAWING_TOP - bounds.y) : drawing;
}

/** Puts what changed in the page's drawing, leaving the rest where it is. */
function arrangePage(drawing: readonly DrawingElement[], changedIds: ReadonlySet<string>): readonly DrawingElement[] {
  // Attached lines have no place of their own: they are drawn again between their shapes.
  const isPlaced = (element: DrawingElement) => !isLine(element) || (element.startId === null && element.endId === null);
  const placed = drawing.filter((element) => isPlaced(element) && changedIds.has(element.id));
  const settled = drawing.filter((element) => isPlaced(element) && !changedIds.has(element.id));
  const arranged = new Map(
    [...settled, ...closeGap(settled, keepInsideMargins(shrinkToFit(placed)))].map((element) => [element.id, element]),
  );
  const joined = updateAttachedLines(drawing.map((element) => arranged.get(element.id) ?? element));
  return moveToTop(keepInsideMargins(shrinkToFit(joined)));
}

function arrangeBoard(
  previous: HeroBoard,
  elements: readonly DrawingElement[],
  droppedOnPageIds: ReadonlySet<string> = NO_IDS,
): HeroBoard {
  const previousElements = new Set(previous.elements);
  const changedIds = new Set(elements.filter((element) => !previousElements.has(element)).map(({ id }) => id));
  const links = linksOf(elements, previous.links, changedIds);
  // What was released over the page belongs to it, even if its center is still outside.
  const isOnPage = (element: DrawingElement) =>
    droppedOnPageIds.has(element.id) || containsPoint(SHEET, centerOf(elementBounds(element)));
  const placedIds = new Set(elements.filter(isOnPage).map(({ id }) => id));
  const pageIds = bringLinkedLines(elements, placedIds, links);
  const attached = attachOnSameSide(elements, pageIds, links);
  const pageDrawing = arrangePage(attached.filter(({ id }) => pageIds.has(id)), changedIds);
  const pageElementsById = new Map(pageDrawing.map((element) => [element.id, element]));
  return { elements: attached.map((element) => pageElementsById.get(element.id) ?? element), pageIds, links };
}

/** Applies a change made with the tools: something drawn, resized, written or deleted. */
export function changeBoard(board: HeroBoard, elements: readonly DrawingElement[]): HeroBoard {
  return arrangeBoard(board, elements);
}

function replaceMoved({ elements }: HeroBoard, movedElements: readonly DrawingElement[]): DrawingElement[] {
  const movedById = new Map(movedElements.map((element) => [element.id, element]));
  return elements.map((element) => movedById.get(element.id) ?? element);
}

/** Moves elements to the page. Arrows left behind stay where they were. */
export function dropOnPage(board: HeroBoard, movedElements: readonly DrawingElement[]): HeroBoard {
  return arrangeBoard(board, replaceMoved(board, movedElements), new Set(movedElements.map(({ id }) => id)));
}

/** Moves elements around the board or out of the page. Here too, arrows on the other side stay. */
export function dropOnBoard(board: HeroBoard, movedElements: readonly DrawingElement[]): HeroBoard {
  return arrangeBoard(board, replaceMoved(board, movedElements));
}

/** Room the text leaves for the drawing. */
export function drawingSpace({ elements, pageIds }: HeroBoard): number {
  const bounds = combinedBounds(elements.filter(({ id }) => pageIds.has(id)));
  return bounds ? bounds.height + 2 * DRAWING_MARGIN : 0;
}
