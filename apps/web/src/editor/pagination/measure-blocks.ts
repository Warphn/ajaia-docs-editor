import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { EditorView } from '@tiptap/pm/view';
import { PAGE_CONTENT_HEIGHT_PX } from '../page-format';
import type { FlowBlock, LineStart } from './page-flow';

/** Converts screen coordinates into pixels of the page, whatever the canvas zoom. */
interface PageScale {
  top: number;
  zoom: number;
}

const SPLITTABLE_CONTAINERS = new Set(['bulletList', 'orderedList', 'listItem', 'blockquote']);

/** Text of a block, without what the editor draws over it (other people's names, page breaks). */
function textNodesOf(element: HTMLElement): Text[] {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, (node) => {
    if (node instanceof HTMLElement) {
      return node.classList.contains('ProseMirror-widget') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
    }
    return NodeFilter.FILTER_ACCEPT;
  });
  const textNodes: Text[] = [];
  while (walker.nextNode()) {
    textNodes.push(walker.currentNode as Text);
  }
  return textNodes;
}

/** Finds line starts by measuring single characters: the browser has no list of lines to ask for. */
function createLineFinder(view: EditorView, element: HTMLElement, scale: PageScale) {
  const textNodes = textNodesOf(element);
  const textLength = textNodes.reduce((length, { data }) => length + data.length, 0);
  const lineHeight = parseFloat(getComputedStyle(element).lineHeight);

  function locate(characterIndex: number): { node: Text; offset: number } {
    let offset = characterIndex;
    for (const node of textNodes) {
      if (offset < node.data.length) {
        return { node, offset };
      }
      offset -= node.data.length;
    }
    throw new RangeError('Character outside the text');
  }

  /** Top of the line this character is on. The box of a character is shorter than its line. */
  function lineTopAt(characterIndex: number): number {
    const { node, offset } = locate(characterIndex);
    const range = document.createRange();
    range.setStart(node, offset);
    range.setEnd(node, offset + 1);
    const bounds = range.getBoundingClientRect();
    return ((bounds.top + bounds.bottom) / 2 - scale.top) / scale.zoom - lineHeight / 2;
  }

  return (limit: number): LineStart | null => {
    const isBelow = (characterIndex: number) => lineTopAt(characterIndex) + lineHeight > limit;
    if (textLength === 0 || !isBelow(textLength - 1)) {
      return null;
    }
    let lowest = 0;
    let highest = textLength - 1;
    while (lowest < highest) {
      const middle = Math.floor((lowest + highest) / 2);
      if (isBelow(middle)) {
        highest = middle;
      } else {
        lowest = middle + 1;
      }
    }
    const { node, offset } = locate(lowest);
    const top = lineTopAt(lowest);
    return { position: view.posAtDOM(node, offset), top, isFirst: top - lineTopAt(0) < lineHeight / 2 };
  };
}

function measureChildren(
  view: EditorView,
  parent: ProseMirrorNode,
  contentStart: number,
  scale: PageScale,
  parentPosition: number | null,
): FlowBlock[] {
  const blocks: FlowBlock[] = [];
  parent.forEach((node, offset, index) => {
    const ownPosition = contentStart + offset;
    const element = view.nodeDOM(ownPosition);
    if (!(element instanceof HTMLElement)) {
      return;
    }
    const bounds = element.getBoundingClientRect();
    const height = bounds.height / scale.zoom;
    // Whatever moves the first item of a list moves the list.
    const position = index === 0 && parentPosition !== null ? parentPosition : ownPosition;
    const isSplittableText = node.isTextblock && (!node.type.spec.code || height > PAGE_CONTENT_HEIGHT_PX);
    blocks.push({
      position,
      top: (bounds.top - scale.top) / scale.zoom,
      bottom: (bounds.bottom - scale.top) / scale.zoom,
      isHeading: node.type.name === 'heading',
      ...(SPLITTABLE_CONTAINERS.has(node.type.name) && {
        children: () => measureChildren(view, node, ownPosition + 1, scale, position),
      }),
      ...(isSplittableText &&
        node.content.size > 0 && {
          // Only asked of the few texts that cross the end of a page.
          firstLineBelow: (limit: number) => createLineFinder(view, element, scale)(limit),
        }),
    });
  });
  return blocks;
}

/** The document's blocks as they are on screen now, in pixels of the page. */
export function measureBlocks(view: EditorView): FlowBlock[] {
  const bounds = view.dom.getBoundingClientRect();
  const scale = { top: bounds.top, zoom: bounds.width / view.dom.offsetWidth || 1 };
  return measureChildren(view, view.state.doc, 0, scale, null);
}
