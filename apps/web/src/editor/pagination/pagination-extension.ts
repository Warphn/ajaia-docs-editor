import { Extension, useEditorState, type Editor } from '@tiptap/react';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { measureBlocks } from './measure-blocks';
import { flowIntoPages, type PageBreak, type PageFlow } from './page-flow';

interface PaginationState extends Omit<PageFlow, 'breaks'> {
  decorations: DecorationSet;
  /** What the decorations show, to tell whether a new measure changes anything. */
  signature: string;
  /** The person is typing: if their line goes to another page, the canvas goes with it. */
  followsCaret: boolean;
}

const ONE_PAGE: PaginationState = {
  decorations: DecorationSet.empty,
  pageCount: 1,
  continuedPages: [],
  signature: '',
  followsCaret: false,
};
const paginationKey = new PluginKey<PaginationState>('pagination');

function breakInsideText(space: number): HTMLElement {
  const spacer = document.createElement('span');
  spacer.className = 'page-break-in-text';
  spacer.style.height = `${space}px`;
  return spacer;
}

function decorate(view: EditorView, { position, isInsideText, space }: PageBreak): Decoration {
  if (isInsideText) {
    return Decoration.widget(position, () => breakInsideText(space), {
      key: `page-break-${space}`,
      side: -1,
      marks: [],
      ignoreSelection: true,
    });
  }
  const node = view.state.doc.nodeAt(position) as ProseMirrorNode;
  const ownMargin = parseFloat(getComputedStyle(view.nodeDOM(position) as HTMLElement).marginTop);
  return Decoration.node(position, position + node.nodeSize, {
    class: 'page-start',
    style: `--page-start-margin: ${ownMargin + space}px`,
  });
}

/** Measures the document as if it had no page breaks, and shows the ones it needs. */
function paginate(view: EditorView) {
  const sheet = view.dom.closest<HTMLElement>('.document-sheet');
  let next: PaginationState = ONE_PAGE;
  if (sheet) {
    // Nothing is painted in between, so the breaks never flicker.
    sheet.toggleAttribute('data-measuring', true);
    const { breaks, ...flow } = flowIntoPages(measureBlocks(view));
    const roundedBreaks = breaks.map((pageBreak) => ({ ...pageBreak, space: Math.round(pageBreak.space * 10) / 10 }));
    const decorations = roundedBreaks.map((pageBreak) => decorate(view, pageBreak));
    sheet.toggleAttribute('data-measuring', false);
    next = {
      ...flow,
      decorations: DecorationSet.create(view.state.doc, decorations),
      signature: JSON.stringify([roundedBreaks, flow]),
      followsCaret: false,
    };
  }
  const current = paginationKey.getState(view.state) ?? ONE_PAGE;
  if (next.signature !== current.signature) {
    const transaction = view.state.tr.setMeta(paginationKey, next).setMeta('addToHistory', false);
    view.dispatch(current.followsCaret ? transaction.scrollIntoView() : transaction);
  }
}

/**
 * Splits the page into A4 sheets. Only the view changes: the breaks are decorations, so they are not
 * part of the document, its history or what other people receive.
 */
export const Pagination = Extension.create({
  name: 'pagination',

  addProseMirrorPlugins() {
    let requestPagination = () => {};
    return [
      new Plugin<PaginationState>({
        key: paginationKey,
        state: {
          init: () => ONE_PAGE,
          apply(transaction, current) {
            const next = transaction.getMeta(paginationKey) as PaginationState | undefined;
            if (next) {
              return next;
            }
            if (!transaction.docChanged) {
              return current;
            }
            return {
              ...current,
              decorations: current.decorations.map(transaction.mapping, transaction.doc),
              // The breaks may have moved with the text, so the next measure always replaces them.
              signature: 'changed',
              followsCaret: transaction.scrolledIntoView,
            };
          },
        },
        props: {
          decorations: (state) => paginationKey.getState(state)?.decorations,
          handleDOMEvents: { compositionend: () => requestPagination() },
        },
        view(view) {
          let requestedFrame = 0;
          requestPagination = () => {
            cancelAnimationFrame(requestedFrame);
            requestedFrame = requestAnimationFrame(() => {
              // Changing the page in the middle of an accent or an ideogram would cancel it.
              if (!view.isDestroyed && !view.composing) {
                paginate(view);
              }
            });
          };
          // Also covers fonts and pictures that arrive later, and drawings being edited.
          const sizeObserver = new ResizeObserver(requestPagination);
          sizeObserver.observe(view.dom);
          return {
            update: (_view, previousState) => {
              if (previousState.doc !== view.state.doc) {
                requestPagination();
              }
            },
            destroy: () => {
              sizeObserver.disconnect();
              cancelAnimationFrame(requestedFrame);
            },
          };
        },
      }),
    ];
  },
});

/** How many sheets the document takes, updated as people type. */
export function usePages(editor: Editor): Omit<PageFlow, 'breaks'> {
  return useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => {
      const { pageCount, continuedPages } = paginationKey.getState(currentEditor.state) ?? ONE_PAGE;
      return { pageCount, continuedPages };
    },
  });
}
