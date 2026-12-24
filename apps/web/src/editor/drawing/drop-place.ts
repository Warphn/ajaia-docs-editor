import type { Editor } from '@tiptap/react';
import type { DocumentPlace } from './document-drawings';
import { DRAWING_BLOCK } from './drawing-block-extension';
import { drawingFrameIn, type DrawingFrame } from './drawing-frame';

/** Rectangle in client coordinates; a height of zero means a line between two blocks. */
export interface DropIndicator {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface DropPlace {
  place: DocumentPlace;
  /** Coordinates of the drawing that receives the elements, when it already exists. */
  frame: DrawingFrame | null;
  indicator: DropIndicator;
}

interface MeasuredBlock {
  element: HTMLElement;
  bounds: DOMRect;
  drawingId: string | null;
}

/** In screen pixels; larger than the space between any two blocks of a page. */
const MAX_DISTANCE_TO_NEXT_BLOCK = 24;

function measureBlocks(editor: Editor): MeasuredBlock[] {
  const blocks: MeasuredBlock[] = [];
  editor.state.doc.forEach((node, position) => {
    const element = editor.view.nodeDOM(position);
    if (element instanceof HTMLElement) {
      const drawingId = node.type.name === DRAWING_BLOCK ? (node.attrs.drawingId as string) : null;
      blocks.push({ element, bounds: element.getBoundingClientRect(), drawingId });
    }
  });
  return blocks;
}

/**
 * Where elements released at this height would go: into the drawing under the pointer, or between the
 * two closest blocks. Paragraphs and lists are never split.
 */
export function findDropPlace(
  editor: Editor,
  clientY: number,
  { canJoinDrawings }: { canJoinDrawings: boolean },
): DropPlace {
  const blocks = measureBlocks(editor);
  const target = blocks.find(
    ({ drawingId, bounds }) => canJoinDrawings && drawingId !== null && clientY >= bounds.top && clientY <= bounds.bottom,
  );
  if (target) {
    const { left, top, width, height } = target.bounds;
    return {
      place: { drawingId: target.drawingId!, blockIndex: blocks.indexOf(target), isExistingDrawing: true },
      frame: drawingFrameIn(target.element),
      indicator: { left, top, width, height },
    };
  }
  const nextIndex = blocks.findIndex(({ bounds }) => clientY < bounds.top + bounds.height / 2);
  const blockIndex = nextIndex === -1 ? blocks.length : nextIndex;
  const previousBottom = blocks[blockIndex - 1]?.bounds.bottom;
  const nextTop = blocks[blockIndex]?.bounds.top;
  const middle = ((previousBottom ?? nextTop ?? clientY) + (nextTop ?? previousBottom ?? clientY)) / 2;
  // Between two pages, the line goes to the top of the next one instead of the space between the sheets.
  const top = Math.max(middle, (nextTop ?? middle) - MAX_DISTANCE_TO_NEXT_BLOCK);
  const { left, width } = editor.view.dom.getBoundingClientRect();
  return {
    place: { drawingId: crypto.randomUUID(), blockIndex, isExistingDrawing: false },
    frame: null,
    indicator: { left, top, width, height: 0 },
  };
}
