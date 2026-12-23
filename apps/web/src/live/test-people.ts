import { Editor } from '@tiptap/react';
import * as Y from 'yjs';
import type { DrawingElement } from '../drawing/model/types';
import { documentElementIds } from '../editor/drawing/document-drawings';
import { createDrawingTransfer } from '../editor/drawing/drawing-transfer';
import { createEditorExtensions } from '../editor/editor-extensions';
import { createCanvasStore } from './canvas-store';
import { createUndoManager, livePartsOf } from './live-document';
import { createSharedContentExtension } from './live-extensions';
import { keepElementsOnUndo } from './undo-safety';

/** Everything one browser has open, without the connection. */
export function openAs(liveDocument: Y.Doc) {
  const undoManager = createUndoManager(liveDocument);
  keepElementsOnUndo(liveDocument, undoManager);
  const store = createCanvasStore(liveDocument, undoManager);
  const editor = new Editor({
    extensions: [
      ...createEditorExtensions(),
      createSharedContentExtension(livePartsOf(liveDocument).content, undoManager),
    ],
  });
  return {
    liveDocument,
    undoManager,
    store,
    editor,
    transfer: createDrawingTransfer(editor, store, undoManager),
    canvasIds: () => store.getElements().map(({ id }) => id).sort(),
    documentIds: () => [...documentElementIds(editor.state.doc)].sort(),
  };
}

export type OpenDocument = ReturnType<typeof openAs>;

/** A document with these paragraphs and drawings, as the server would send it. */
export function createDocumentWith(paragraphs: string[], elements: readonly DrawingElement[] = []): Uint8Array {
  const liveDocument = new Y.Doc();
  const { content, canvas } = livePartsOf(liveDocument);
  content.push(
    paragraphs.map((text) => {
      const paragraph = new Y.XmlElement('paragraph');
      paragraph.insert(0, [new Y.XmlText(text)]);
      return paragraph;
    }),
  );
  elements.forEach((element, order) => canvas.set(element.id, { element, order }));
  return Y.encodeStateAsUpdate(liveDocument);
}

export function copyOf(state: Uint8Array): Y.Doc {
  const liveDocument = new Y.Doc();
  Y.applyUpdate(liveDocument, state);
  return liveDocument;
}

/** Exchanges everything two people changed, as their connections would. */
export function synchronize(first: Y.Doc, second: Y.Doc) {
  const forSecond = Y.encodeStateAsUpdate(first, Y.encodeStateVector(second));
  const forFirst = Y.encodeStateAsUpdate(second, Y.encodeStateVector(first));
  Y.applyUpdate(second, forSecond, 'remote');
  Y.applyUpdate(first, forFirst, 'remote');
}
