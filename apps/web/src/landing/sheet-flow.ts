import { PAGE_PITCH_PX } from '../editor/page-format';
import { flowIntoPages } from '../editor/pagination/page-flow';

export type RowKind = 'title' | 'heading' | 'line' | 'last-line' | 'code';

export interface Row {
  id: string;
  kind: RowKind;
  text: string;
}

export interface PlacedRow extends Row {
  pageIndex: number;
  /** Pixels from the first line of its page. */
  top: number;
}

const LINE_HEIGHT = 27;
const ROW_HEIGHTS: Record<RowKind, number> = { title: 58, heading: 58, line: LINE_HEIGHT, 'last-line': LINE_HEIGHT + 12, code: 0 };
const CODE_LINE_HEIGHT = 22;
const CODE_PADDING = 28;
const CODE_MARGIN = 16;

const heightOf = ({ kind, text }: Row) =>
  kind === 'code' ? text.split('\n').length * CODE_LINE_HEIGHT + CODE_PADDING + CODE_MARGIN : ROW_HEIGHTS[kind];

/** Places rows on A4 pages with the rules the editor uses. */
export function placeRows(rows: readonly Row[]): PlacedRow[] {
  let height = 0;
  const blocks = rows.map((row, position) => {
    const top = height;
    height += heightOf(row);
    return { position, top, bottom: height, isHeading: row.kind === 'heading' };
  });
  const { breaks } = flowIntoPages(blocks);
  return rows.map((row, position) => {
    const addedSpace = breaks.reduce((space, pageBreak) => (pageBreak.position <= position ? space + pageBreak.space : space), 0);
    const top = blocks[position]!.top + addedSpace;
    const pageIndex = Math.floor((top + 1) / PAGE_PITCH_PX);
    return { ...row, pageIndex, top: top - pageIndex * PAGE_PITCH_PX };
  });
}
