import type { Editor } from '@tiptap/react';
import type { UndoManager } from 'yjs';
import type { DrawingElement } from '../../drawing/model/types';
import type { CanvasStore } from '../../live/canvas-store';
import { asOneUndoStep } from '../../live/live-document';
import { findDrawing, insertDrawingElements, moveDrawingBlock, removeDrawing, type DocumentPlace } from './document-drawings';

/** Moves drawings between the canvas and the document. Each move is one undo step for both sides. */
export function createDrawingTransfer(editor: Editor, canvasStore: CanvasStore, undoManager: UndoManager) {
  return {
    /** Moves elements from the canvas into the document, given their coordinates there. */
    moveToDocument(documentElements: readonly DrawingElement[], place: DocumentPlace) {
      asOneUndoStep(undoManager, () => {
        editor.view.dispatch(insertDrawingElements(editor.state.tr, documentElements, place));
        canvasStore.remove(new Set(documentElements.map(({ id }) => id)));
      });
    },
    /** Moves a whole drawing out of the document, given its elements' coordinates on the canvas. */
    moveToCanvas(drawingId: string, canvasElements: readonly DrawingElement[]) {
      const drawing = findDrawing(editor.state.doc, drawingId);
      if (!drawing) {
        return; // Someone else removed it during the drag.
      }
      asOneUndoStep(undoManager, () => {
        // Out first: the server treats a shape found in both places as a duplicate on the canvas.
        editor.view.dispatch(removeDrawing(editor.state.tr, drawing));
        canvasStore.add(canvasElements);
      });
    },
    /** Adds elements that were never on the canvas, such as a shape drawn directly over the page. */
    addToDocument(documentElements: readonly DrawingElement[], place: DocumentPlace) {
      asOneUndoStep(undoManager, () => editor.view.dispatch(insertDrawingElements(editor.state.tr, documentElements, place)));
    },
    /** Moves a drawing between other blocks of the document. */
    moveInDocument(drawingId: string, blockIndex: number) {
      asOneUndoStep(undoManager, () => moveDrawingBlock(editor, drawingId, blockIndex));
    },
  };
}
