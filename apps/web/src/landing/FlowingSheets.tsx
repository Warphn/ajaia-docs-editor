import { Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../components/Button';
import { PAGE_FORMAT_MM, PAGE_WIDTH_PX } from '../editor/page-format';
import { placeRows } from './sheet-flow';
import { MAX_CONTEXT_LINES, MIN_CONTEXT_LINES, sheetRows } from './sheet-text';

const STARTING_LINES = 5;
const PAGE_HEIGHT_PX = (PAGE_WIDTH_PX * PAGE_FORMAT_MM.height) / PAGE_FORMAT_MM.width;
const PAGE_MARGIN_PX = (PAGE_WIDTH_PX * PAGE_FORMAT_MM.margin) / PAGE_FORMAT_MM.width;
const SPACE_BETWEEN_PAGES = 60;
const VIEW_BOX = { width: 2 * PAGE_WIDTH_PX + SPACE_BETWEEN_PAGES, height: PAGE_HEIGHT_PX };

/** Two sheets seen from afar. Lines that go to the next page travel there. */
export function FlowingSheets() {
  const [lineCount, setLineCount] = useState(STARTING_LINES);
  const rows = placeRows(sheetRows(lineCount));
  const pageLeft = (pageIndex: number) => pageIndex * (PAGE_WIDTH_PX + SPACE_BETWEEN_PAGES);

  return (
    <div>
      <div className="flowing-sheets" style={{ aspectRatio: `${VIEW_BOX.width} / ${VIEW_BOX.height}` }}>
        <div className="flowing-sheets-world scaled-to-fit" style={{ width: VIEW_BOX.width, height: VIEW_BOX.height, '--natural-width': VIEW_BOX.width } as React.CSSProperties} aria-hidden="true">
          {[0, 1].map((pageIndex) => (
            <div key={pageIndex} className="flowing-sheet" style={{ left: pageLeft(pageIndex), width: PAGE_WIDTH_PX, height: PAGE_HEIGHT_PX }} />
          ))}
          {rows.map(({ id, kind, text, pageIndex, top }) => (
            <div
              key={id}
              data-kind={kind}
              className="flowing-row"
              style={{ transform: `translate(${pageLeft(pageIndex) + PAGE_MARGIN_PX}px, ${PAGE_MARGIN_PX + top}px)` }}
            >
              {text}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Button variant="secondary" disabled={lineCount === MAX_CONTEXT_LINES} onClick={() => setLineCount(lineCount + 1)}>
          <Plus size={16} aria-hidden="true" />
          Add a line
        </Button>
        <Button variant="secondary" disabled={lineCount === MIN_CONTEXT_LINES} onClick={() => setLineCount(lineCount - 1)}>
          <Minus size={16} aria-hidden="true" />
          Remove a line
        </Button>
      </div>
    </div>
  );
}
