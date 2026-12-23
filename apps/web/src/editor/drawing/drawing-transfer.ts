import type { Editor } from '@tiptap/react';
import type { UndoManager } from 'yjs';
import { translateElements } from '../../drawing/model/transform';
import type { DrawingElement, Point } from '../../drawing/model/types';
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
    /**
     * Moves a whole drawing out of the document, with its origin at this point of the canvas. Takes the
     * drawing as it is now, not as it was when the drag started: someone may have added to it meanwhile.
     */
    moveToCanvas(drawingId: string, origin: Point): readonly DrawingElement[] {
      const drawing = findDrawing(editor.state.doc, drawingId);
      if (!drawing) {
        return []; // Someone else removed it during the drag.
      }
      const canvasElements = translateElements(drawing.elements, origin.x, origin.y);
      asOneUndoStep(undoManager, () => {
        // Out first: the server treats a shape found in both places as a duplicate on the canvas.
        editor.view.dispatch(removeDrawing(editor.state.tr, drawing));
        canvasStore.add(canvasElements);
      });
      return canvasElements;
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
