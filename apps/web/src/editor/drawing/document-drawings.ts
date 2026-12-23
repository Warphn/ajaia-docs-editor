import type { Editor } from '@tiptap/react';
import { closeHistory } from '@tiptap/pm/history';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { Transaction } from '@tiptap/pm/state';
import { updateAttachedLines } from '../../drawing/model/arrow-binding';
import type { DocumentPlace } from '../../drawing/model/drawing-store';
import { parseDrawingElements } from '../../drawing/model/parse-elements';
import { normalizeOrigin } from '../../drawing/model/transform';
import type { DrawingElement } from '../../drawing/model/types';
import { DRAWING_BLOCK } from './drawing-block-extension';

export interface DocumentDrawing {
  drawingId: string;
  elements: readonly DrawingElement[];
  position: number;
  blockIndex: number;
  node: ProseMirrorNode;
}

/** Every drawing in the document. Drawings nested in quotes or lists report their top-level block. */
export function documentDrawings(doc: ProseMirrorNode): DocumentDrawing[] {
  const drawings: DocumentDrawing[] = [];
  doc.forEach((block, blockPosition, blockIndex) => {
    const collect = (node: ProseMirrorNode, position: number) => {
      if (node.type.name === DRAWING_BLOCK) {
        const { drawingId, elements } = node.attrs as Pick<DocumentDrawing, 'drawingId' | 'elements'>;
        drawings.push({ drawingId, elements, position, blockIndex, node });
      }
    };
    collect(block, blockPosition);
    block.descendants((node, offset) => collect(node, blockPosition + 1 + offset));
  });
  return drawings;
}

export function findDrawing(doc: ProseMirrorNode, drawingId: string): DocumentDrawing | undefined {
  return documentDrawings(doc).find((drawing) => drawing.drawingId === drawingId);
}

export function documentElementIds(doc: ProseMirrorNode): Set<string> {
  return new Set(documentDrawings(doc).flatMap(({ elements }) => elements.map(({ id }) => id)));
}

/** The same ids read from saved HTML, where there is no editor document to look at. */
export function elementIdsInHtml(html: string): Set<string> {
  const parsedDocument = new DOMParser().parseFromString(html, 'text/html');
  const blocks = [...parsedDocument.querySelectorAll('div[data-type="drawing"]')];
  return new Set(blocks.flatMap((block) => parseDrawingElements(block.getAttribute('data-drawing')).map(({ id }) => id)));
}

/** Document position just before the top-level block with this index. */
function positionOfBlock(doc: ProseMirrorNode, blockIndex: number): number {
  let position = 0;
  for (let index = 0; index < Math.min(blockIndex, doc.childCount); index += 1) {
    position += doc.child(index).nodeSize;
  }
  return position;
}

/** Changes the elements of a drawing; one left without elements is removed from the document. */
function replaceElements(
  transaction: Transaction,
  drawing: DocumentDrawing,
  elements: readonly DrawingElement[],
): Transaction {
  if (elements.length === 0) {
    return transaction.delete(drawing.position, drawing.position + drawing.node.nodeSize);
  }
  return transaction.setNodeMarkup(drawing.position, undefined, {
    ...drawing.node.attrs,
    elements: updateAttachedLines(elements),
  });
}

/** Stores the result of one gesture made inside a drawing, as an undo step of the document. */
export function commitDrawing(editor: Editor, drawingId: string, elements: readonly DrawingElement[]) {
  const drawing = findDrawing(editor.state.doc, drawingId);
  if (drawing) {
    editor.view.dispatch(replaceElements(closeHistory(editor.state.tr), drawing, elements));
  }
}

/** Adds elements to an existing drawing, or as a new drawing between two blocks. */
export function insertDrawingElements(
  transaction: Transaction,
  elements: readonly DrawingElement[],
  place: DocumentPlace,
): Transaction {
  const existing = findDrawing(transaction.doc, place.drawingId);
  if (existing) {
    return replaceElements(transaction, existing, [...existing.elements, ...elements]);
  }
  const blockType = transaction.doc.type.schema.nodes[DRAWING_BLOCK]!;
  const ownElements = updateAttachedLines(normalizeOrigin(elements).elements);
  const block = blockType.create({ drawingId: place.drawingId, elements: ownElements });
  return transaction.insert(positionOfBlock(transaction.doc, place.blockIndex), block);
}

/** Removes elements from the document, along with the drawings left empty. */
export function removeDrawingElements(transaction: Transaction, elementIds: ReadonlySet<string>): Transaction {
  // From the end, so earlier positions stay valid.
  for (const drawing of documentDrawings(transaction.doc).reverse()) {
    const remaining = drawing.elements.filter(({ id }) => !elementIds.has(id));
    if (remaining.length < drawing.elements.length) {
      replaceElements(transaction, drawing, remaining);
    }
  }
  return transaction;
}

/** Moves a whole drawing block between other blocks. Returns false when it is already there. */
export function moveDrawingBlock(editor: Editor, drawingId: string, blockIndex: number): boolean {
  const { state, view } = editor;
  const drawing = findDrawing(state.doc, drawingId);
  if (!drawing || blockIndex === drawing.blockIndex || blockIndex === drawing.blockIndex + 1) {
    return false;
  }
  const target = positionOfBlock(state.doc, blockIndex);
  const transaction = state.tr.delete(drawing.position, drawing.position + drawing.node.nodeSize);
  view.dispatch(transaction.insert(transaction.mapping.map(target), drawing.node));
  return true;
}
