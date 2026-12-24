import { EditorContent, type Editor } from '@tiptap/react';
import { PAGE_FORMAT_MM, PAGE_GAP_MM } from '../page-format';
import { usePages } from './pagination-extension';

const { height: PAGE_HEIGHT_MM, margin: PAGE_MARGIN_MM } = PAGE_FORMAT_MM;

/** The document as a stack of A4 sheets, each with what the printed page will have. */
export function DocumentSheet({ editor }: { editor: Editor }) {
  const { pageCount, continuedPages } = usePages(editor);
  const pagesHeight = pageCount * PAGE_HEIGHT_MM + (pageCount - 1) * PAGE_GAP_MM;
  return (
    <article
      className="print-page document-sheet rounded-sm border border-line bg-sheet shadow-[0_1px_3px_rgba(27,34,48,0.08)]"
      style={{ minHeight: `${pagesHeight}mm` }}
    >
      {Array.from({ length: pageCount - 1 }, (_, breakIndex) => (
        <SheetGap
          key={breakIndex}
          pageNumber={breakIndex + 2}
          pageCount={pageCount}
          isCrossed={continuedPages.includes(breakIndex + 1)}
        />
      ))}
      <EditorContent editor={editor} />
    </article>
  );
}

/** Bottom margin of a page, the space between the two sheets, and the top margin of the next page. */
function SheetGap({ pageNumber, pageCount, isCrossed }: { pageNumber: number; pageCount: number; isCrossed: boolean }) {
  const pagesAbove = pageNumber - 1;
  const top = pagesAbove * PAGE_HEIGHT_MM + (pagesAbove - 1) * PAGE_GAP_MM - PAGE_MARGIN_MM;
  return (
    <div
      aria-hidden="true"
      data-crossed={isCrossed || undefined}
      className="print-hidden sheet-gap"
      style={{ top: `${top}mm`, height: `${2 * PAGE_MARGIN_MM + PAGE_GAP_MM}mm` }}
    >
      <div className="sheet-gap-space" style={{ height: `${PAGE_GAP_MM}mm` }}>
        <span>
          Page {pageNumber} of {pageCount}
        </span>
      </div>
    </div>
  );
}
