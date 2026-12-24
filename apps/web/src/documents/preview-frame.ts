import { combinedBounds, elementBounds } from '../drawing/model/geometry';
import type { Bounds, DrawingElement } from '../drawing/model/types';
import { PAGE_WIDTH_PX } from '../editor/page-format';

/** Width divided by height of a document's thumbnail. */
export const PREVIEW_RATIO = 4 / 3;
/** Canvas left visible around the page and the drawings. */
const MARGIN = 56;
/** Beyond this, the text would be too small to recognize the document. */
const MAX_WIDTH = 1500;

const heightFor = (width: number) => width / PREVIEW_RATIO;

/**
 * The part of the canvas a thumbnail shows, measured from the page's corner: the top of the page, and
 * the drawings beside it when there are any.
 */
export function framePreview(canvasElements: readonly DrawingElement[]): Bounds {
  const pageLeft = -MARGIN;
  const pageRight = PAGE_WIDTH_PX + MARGIN;
  const visibleElements = canvasElements.filter((element) => {
    const { y, height } = elementBounds(element);
    return y + height > -MARGIN && y < heightFor(MAX_WIDTH) - MARGIN;
  });
  const drawings = combinedBounds(visibleElements);
  const left = drawings ? Math.min(pageLeft, drawings.x - MARGIN) : pageLeft;
  const right = drawings ? Math.max(pageRight, drawings.x + drawings.width + MARGIN) : pageRight;

  // Too wide for everything: the page always stays, then the right side, where most people draw.
  const visibleRight = Math.min(right, pageLeft + MAX_WIDTH);
  const visibleLeft = Math.max(left, visibleRight - MAX_WIDTH);
  const width = visibleRight - visibleLeft;
  return { x: visibleLeft, y: -MARGIN, width, height: heightFor(width) };
}
