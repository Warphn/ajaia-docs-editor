import { defaultDeleteFilter, defaultProtectedNodes, ySyncPluginKey } from '@tiptap/y-tiptap';
import * as Y from 'yjs';
import type { DrawingElement } from '../drawing/model/types';

/** An element of the canvas. Elements are drawn from the lowest `order` to the highest. */
export interface CanvasEntry {
  element: DrawingElement;
  order: number;
}

/**
 * The parts of a document everyone edits together. The API reads the same names
 * (apps/api/src/modules/collaboration/live-document.ts); the shared example in
 * /fixtures/live-document.json is checked by the tests of both apps.
 */
export function livePartsOf(liveDocument: Y.Doc) {
  return {
    content: liveDocument.getXmlFragment('content'),
    canvas: liveDocument.getMap<CanvasEntry>('canvas'),
    details: liveDocument.getMap<unknown>('details'),
  };
}

/** Marks changes made here to the canvas, which this person can undo. */
export const CANVAS_CHANGE = { source: 'canvas' };

/** Whether someone else changed a drawing of the page after this person added it. */
function isDrawingChangedByOthers(item: Y.Item, ownClientId: number): boolean {
  if (!(item.content instanceof Y.ContentType) || !(item.content.type instanceof Y.XmlElement)) {
    return false;
  }
  const lastChange = item.content.type._map.get('elements');
  return lastChange !== undefined && lastChange.id.client !== ownClientId;
}

/**
 * One undo history for the text and the canvas, so moving a drawing between them is one step. It only
 * undoes what this person did, whatever others changed since.
 */
export function createUndoManager(liveDocument: Y.Doc): Y.UndoManager {
  const { content, canvas } = livePartsOf(liveDocument);
  return new Y.UndoManager([content, canvas], {
    trackedOrigins: new Set([ySyncPluginKey, CANVAS_CHANGE]),
    // Undoing "add a paragraph" or "add a drawing" keeps it when someone else has worked on it since.
    deleteFilter: (item) =>
      defaultDeleteFilter(item, defaultProtectedNodes) && !isDrawingChangedByOthers(item, liveDocument.clientID),
    captureTransaction: (transaction) => transaction.meta.get('addToHistory') !== false,
  });
}

/** Runs a change as one undo step, separate from what was typed or drawn right before and after. */
export function asOneUndoStep(undoManager: Y.UndoManager, change: () => void) {
  undoManager.stopCapturing();
  change();
  undoManager.stopCapturing();
}
