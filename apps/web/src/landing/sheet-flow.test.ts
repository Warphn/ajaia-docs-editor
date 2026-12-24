import { describe, expect, it } from 'vitest';
import { PAGE_CONTENT_HEIGHT_PX } from '../editor/page-format';
import { placeRows } from './sheet-flow';
import { MAX_CONTEXT_LINES, MIN_CONTEXT_LINES, sheetRows } from './sheet-text';

const lineCounts = Array.from({ length: MAX_CONTEXT_LINES - MIN_CONTEXT_LINES + 1 }, (_, index) => MIN_CONTEXT_LINES + index);

describe('sheets of the landing page', () => {
  it.each(lineCounts)('fit two pages and never end one with a heading, with %i lines', (lineCount) => {
    const rows = placeRows(sheetRows(lineCount));
    expect(new Set(rows.map(({ pageIndex }) => pageIndex))).toEqual(new Set([0, 1]));
    expect(rows.every(({ top }) => top >= -1 && top < PAGE_CONTENT_HEIGHT_PX)).toBe(true);
    const lastOfFirstPage = rows.filter(({ pageIndex }) => pageIndex === 0).at(-1)!;
    expect(lastOfFirstPage.kind).not.toBe('heading');
  });

  it('moves something else to the second page as the text grows', () => {
    const firstOfSecondPage = lineCounts.map((lineCount) => placeRows(sheetRows(lineCount)).find(({ pageIndex }) => pageIndex === 1)!.id);
    expect(new Set(firstOfSecondPage).size).toBeGreaterThan(2);
  });
});
