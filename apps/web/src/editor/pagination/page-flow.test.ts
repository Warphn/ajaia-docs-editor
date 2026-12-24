import { describe, expect, it } from 'vitest';
import { PAGE_CONTENT_HEIGHT_PX, PAGE_PITCH_PX } from '../page-format';
import { flowIntoPages, type FlowBlock } from './page-flow';

const LINE_HEIGHT = 20;

/** Stacks blocks one after the other; the position of each one is its order. */
function stack(...blocks: { height: number; build?: (block: FlowBlock) => FlowBlock }[]): FlowBlock[] {
  let top = 0;
  return blocks.map(({ height, build = (block) => block }, position) => {
    const block = build({ position, top, bottom: top + height, isHeading: false });
    top += height;
    return block;
  });
}

const box = (height: number) => ({ height });
const heading = (height: number) => ({ height, build: (block: FlowBlock) => ({ ...block, isHeading: true }) });
/** Text made of lines; the position of a line is 1000 plus its number. */
const text = (lineCount: number) => ({
  height: lineCount * LINE_HEIGHT,
  build: (block: FlowBlock): FlowBlock => ({
    ...block,
    firstLineBelow: (limit) => {
      const lines = Array.from({ length: lineCount }, (_, index) => ({
        position: 1000 + index,
        top: block.top + index * LINE_HEIGHT,
        isFirst: index === 0,
      }));
      return lines.find((line) => line.top + LINE_HEIGHT > limit) ?? null;
    },
  }),
});

describe('flowIntoPages', () => {
  it('keeps a short document on one page', () => {
    expect(flowIntoPages(stack(box(300), text(10)))).toEqual({ breaks: [], pageCount: 1, continuedPages: [] });
    expect(flowIntoPages([]).pageCount).toBe(1);
  });

  it('accepts content that fills the page exactly', () => {
    expect(flowIntoPages(stack(box(PAGE_CONTENT_HEIGHT_PX))).pageCount).toBe(1);
  });

  it('moves a block that does not fit to the top of the next page', () => {
    const { breaks, pageCount } = flowIntoPages(stack(box(800), box(300)));
    expect(breaks).toEqual([{ position: 1, isInsideText: false, space: PAGE_PITCH_PX - 800 }]);
    expect(pageCount).toBe(2);
  });

  it('splits a text at the first line that does not fit', () => {
    const { breaks } = flowIntoPages(stack(box(900), text(5)));
    // One line of 20 px fits in the 33 px left on the page.
    expect(breaks).toEqual([{ position: 1001, isInsideText: true, space: PAGE_PITCH_PX - 920 }]);
  });

  it('moves the whole text when not even its first line fits', () => {
    const { breaks } = flowIntoPages(stack(box(920), text(5)));
    expect(breaks).toEqual([{ position: 1, isInsideText: false, space: PAGE_PITCH_PX - 920 }]);
  });

  it('splits a very long text as many times as needed', () => {
    const { breaks, pageCount } = flowIntoPages(stack(text(120)));
    // 46 lines per page.
    expect(breaks.map(({ position }) => position)).toEqual([1046, 1092]);
    expect(pageCount).toBe(3);
  });

  it('does not leave headings alone at the end of a page', () => {
    const { breaks } = flowIntoPages(stack(box(800), heading(40), heading(30), box(200)));
    expect(breaks.map(({ position }) => position)).toEqual([1]);
  });

  it('splits lists between their items', () => {
    const list = {
      height: 1200,
      build: (block: FlowBlock): FlowBlock => ({
        ...block,
        children: () => stack(...Array.from({ length: 4 }, () => box(300))).map((item, index) => ({ ...item, position: 10 + index })),
      }),
    };
    expect(flowIntoPages(stack(list)).breaks.map(({ position }) => position)).toEqual([13]);
  });

  it('lets something taller than a page go on over the next one', () => {
    const { breaks, pageCount, continuedPages } = flowIntoPages(stack(box(1500), box(100)));
    expect(breaks).toEqual([]);
    expect(pageCount).toBe(2);
    expect(continuedPages).toEqual([1]);
  });

  it('places what follows two breaks at the top of the third page', () => {
    const { breaks } = flowIntoPages(stack(box(900), box(900), box(900)));
    const addedSpace = breaks.reduce((total, { space }) => total + space, 0);
    expect(1800 + addedSpace).toBeCloseTo(2 * PAGE_PITCH_PX);
  });
});
