import { PAGE_CONTENT_HEIGHT_PX, PAGE_PITCH_PX } from '../page-format';

/** Start of a line of text: where it is in the document and on the page. */
export interface LineStart {
  position: number;
  top: number;
  isFirst: boolean;
}

/**
 * A block as it would be laid out without any page break. Measures are pixels from the top of the
 * content; positions are document positions.
 */
export interface FlowBlock {
  position: number;
  top: number;
  bottom: number;
  isHeading: boolean;
  /** Blocks inside a list or a quote, which can go to different pages. */
  children?: () => FlowBlock[];
  /** Only for text that can be split: its first line that ends below this height. */
  firstLineBelow?: (limit: number) => LineStart | null;
}

/** Space to add before a block, or in the middle of a text, so that what follows starts a page. */
export interface PageBreak {
  position: number;
  isInsideText: boolean;
  space: number;
}

export interface PageFlow {
  breaks: PageBreak[];
  pageCount: number;
  /** Pages, counted from 0, that begin with something taller than a page still going on. */
  continuedPages: number[];
}

/** Rounding of sub-pixel measures must not push a line that fits to the next page. */
const TOLERANCE = 1;

const pageIndexAt = (height: number) => Math.floor((height + TOLERANCE) / PAGE_PITCH_PX);

/** Decides what starts each page. Blocks move whole; only text, lists and quotes are split. */
export function flowIntoPages(blocks: readonly FlowBlock[]): PageFlow {
  const breaks: PageBreak[] = [];
  const startedPages = new Set([0]);
  /** Space added so far: everything after it is this much lower than it was measured. */
  let addedSpace = 0;
  /** Headings right above the current block, which should not be left alone at the end of a page. */
  let headingsAbove: FlowBlock[] = [];

  const placedTop = ({ top }: { top: number }) => top + addedSpace;
  const isAtPageStart = (item: { top: number }) =>
    placedTop(item) - pageIndexAt(placedTop(item)) * PAGE_PITCH_PX <= TOLERANCE;
  /** End of the page where this height is, as measured without breaks. */
  const pageEndFor = (item: { top: number }) =>
    pageIndexAt(placedTop(item)) * PAGE_PITCH_PX + PAGE_CONTENT_HEIGHT_PX - addedSpace;

  function startPageAt(item: { position: number; top: number }, isInsideText: boolean) {
    const nextPage = pageIndexAt(placedTop(item)) + 1;
    const space = nextPage * PAGE_PITCH_PX - placedTop(item);
    breaks.push({ position: item.position, isInsideText, space });
    startedPages.add(nextPage);
    addedSpace += space;
  }

  function startPageAtBlock(block: FlowBlock) {
    const firstHeading = headingsAbove[0];
    startPageAt(firstHeading && !isAtPageStart(firstHeading) ? firstHeading : block, false);
  }

  function splitText(block: FlowBlock) {
    let line = block.firstLineBelow!(pageEndFor(block) + TOLERANCE);
    while (line) {
      if (isAtPageStart(line)) {
        return; // A single line taller than the page: there is nowhere better to put it.
      }
      if (line.isFirst) {
        startPageAtBlock(block);
      } else {
        startPageAt(line, true);
      }
      line = block.firstLineBelow!(pageEndFor(line) + TOLERANCE);
    }
  }

  function place(block: FlowBlock) {
    const fits = block.bottom <= pageEndFor(block) + TOLERANCE;
    if (!fits && block.children) {
      block.children().forEach(place);
      return;
    }
    if (!fits && block.firstLineBelow) {
      splitText(block);
    } else if (!fits && !isAtPageStart(block)) {
      startPageAtBlock(block);
    }
    headingsAbove = block.isHeading ? [...headingsAbove, block] : [];
  }

  blocks.forEach(place);
  const contentBottom = (blocks.at(-1)?.bottom ?? 0) + addedSpace;
  const pageCount = Math.max(1, pageIndexAt(contentBottom - 2 * TOLERANCE) + 1);
  const pages = Array.from({ length: pageCount }, (_, pageIndex) => pageIndex);
  return { breaks, pageCount, continuedPages: pages.filter((pageIndex) => !startedPages.has(pageIndex)) };
}
