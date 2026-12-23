import type { Editor } from '@tiptap/react';
import { closeHistory } from '@tiptap/pm/history';
import type { Transaction } from '@tiptap/pm/state';
import { createDrawingStore, type DocumentPlace, type DrawingStore, type TransferReference } from '../../drawing/model/drawing-store';
import { withoutDocumentElements } from '../../drawing/model/save-safety';
import type { DrawingElement } from '../../drawing/model/types';
import { documentElementIds, findDrawing, insertDrawingElements, removeDrawingElements } from './document-drawings';

/** One transfer as seen by the document's history. Transfers form a chain through `previousId`. */
interface TransferRecord {
  id: string;
  previousId: string | null;
  direction: TransferReference['direction'];
  canvasElements: readonly DrawingElement[];
}

const idsOf = (elements: readonly DrawingElement[]) => new Set(elements.map(({ id }) => id));

/**
 * Moves drawings between the canvas and the document, keeping each element in exactly one of them.
 *
 * Each side has its own undo history, so a transfer can be undone from either:
 * - on the canvas, the store asks this link to change the document too (`replayTransfer`);
 * - in the document, the transfer marker changes and the canvas is updated to match.
 */
export function createDocumentLink(editor: Editor, initialElements: readonly DrawingElement[]) {
  const transfers = new Map<string, TransferRecord>();
  let documentIds = documentElementIds(editor.state.doc);
  let lastTransferId = editor.state.doc.attrs.transferId as string | null;
  let isTransferring = false;

  const store: DrawingStore = createDrawingStore(withoutDocumentElements(initialElements, documentIds), {
    isInDocument: (elementId) => documentIds.has(elementId),
    onReplayTransfer: replayTransfer,
  });

  /** Changes the document as one undo step of its own, marked as a transfer. */
  function dispatchTransfer(
    direction: TransferRecord['direction'],
    canvasElements: readonly DrawingElement[],
    change: (transaction: Transaction) => Transaction,
  ) {
    const transfer = { id: crypto.randomUUID(), previousId: lastTransferId, direction, canvasElements };
    transfers.set(transfer.id, transfer);
    isTransferring = true;
    try {
      const transaction = change(closeHistory(editor.state.tr)).setDocAttribute('transferId', transfer.id);
      editor.view.dispatch(transaction);
      // Typing right after a transfer must not be undone together with it.
      editor.view.dispatch(closeHistory(editor.state.tr));
    } finally {
      isTransferring = false;
    }
    documentIds = documentElementIds(editor.state.doc);
    lastTransferId = editor.state.doc.attrs.transferId as string | null;
  }

  function insertIntoDocument(transfer: TransferReference) {
    const canvasIds = idsOf(store.getElements());
    const isOnCanvas = ({ id }: DrawingElement) => canvasIds.has(id);
    const elements = transfer.documentElements.filter(isOnCanvas);
    if (elements.length > 0) {
      dispatchTransfer('toDocument', transfer.canvasElements.filter(isOnCanvas), (transaction) =>
        insertDrawingElements(transaction, elements, transfer.place),
      );
    }
  }

  function removeFromDocument(transfer: TransferReference) {
    const elements = transfer.canvasElements.filter(({ id }) => documentIds.has(id));
    if (elements.length > 0) {
      dispatchTransfer('toCanvas', elements, (transaction) => removeDrawingElements(transaction, idsOf(elements)));
    }
  }

  function replayTransfer(transfer: TransferReference, direction: 'undo' | 'redo') {
    const movesToDocument = (transfer.direction === 'toDocument') === (direction === 'redo');
    if (movesToDocument) {
      insertIntoDocument(transfer);
    } else {
      removeFromDocument(transfer);
    }
  }

  function chainOf(transferId: string | null): TransferRecord[] {
    const chain: TransferRecord[] = [];
    let record = transferId === null ? undefined : transfers.get(transferId);
    while (record) {
      chain.push(record);
      record = record.previousId === null ? undefined : transfers.get(record.previousId);
    }
    return chain;
  }

  function putOnCanvas(elements: readonly DrawingElement[]) {
    const canvasIds = idsOf(store.getElements());
    const missing = elements.filter(({ id }) => !canvasIds.has(id) && !documentIds.has(id));
    if (missing.length > 0) {
      store.applyExternally([...store.getElements(), ...missing]);
    }
  }

  function takeFromCanvas(elements: readonly DrawingElement[]) {
    const takenIds = idsOf(elements);
    store.applyExternally(store.getElements().filter(({ id }) => !takenIds.has(id)));
  }

  /** The document's undo or redo crossed one or more transfers: make the canvas follow each of them. */
  function followHistory(currentTransferId: string | null) {
    const previousChain = chainOf(lastTransferId);
    const currentChain = chainOf(currentTransferId);
    const undone = previousChain.filter((record) => !currentChain.includes(record));
    const redone = currentChain.filter((record) => !previousChain.includes(record)).reverse();
    for (const { direction, canvasElements } of undone) {
      (direction === 'toDocument' ? putOnCanvas : takeFromCanvas)(canvasElements);
    }
    for (const { direction, canvasElements } of redone) {
      (direction === 'toDocument' ? takeFromCanvas : putOnCanvas)(canvasElements);
    }
  }

  function handleDocumentChange({ transaction }: { transaction: Transaction }) {
    if (isTransferring || !transaction.docChanged) {
      return;
    }
    documentIds = documentElementIds(editor.state.doc);
    const currentTransferId = editor.state.doc.attrs.transferId as string | null;
    if (currentTransferId !== lastTransferId) {
      followHistory(currentTransferId);
      lastTransferId = currentTransferId;
    }
    store.applyExternally(withoutDocumentElements(store.getElements(), documentIds));
  }

  return {
    store,
    getDocumentIds: (): ReadonlySet<string> => documentIds,
    connect() {
      editor.on('transaction', handleDocumentChange);
      return () => void editor.off('transaction', handleDocumentChange);
    },
    /** Moves elements from the canvas into the document, given their coordinates there. */
    moveToDocument(documentElements: readonly DrawingElement[], place: DocumentPlace) {
      const movedIds = idsOf(documentElements);
      const canvasElements = store.getElements().filter(({ id }) => movedIds.has(id));
      const transfer: TransferReference = { direction: 'toDocument', place, documentElements, canvasElements };
      insertIntoDocument(transfer);
      store.commit(store.getElements().filter(({ id }) => !movedIds.has(id)), transfer);
    },
    /** Moves a whole drawing out of the document, given its elements' coordinates on the canvas. */
    moveToCanvas(drawingId: string, canvasElements: readonly DrawingElement[]) {
      const drawing = findDrawing(editor.state.doc, drawingId);
      if (!drawing) {
        return;
      }
      const transfer: TransferReference = {
        direction: 'toCanvas',
        place: { drawingId, blockIndex: drawing.blockIndex, isExistingDrawing: false },
        documentElements: drawing.elements,
        canvasElements,
      };
      removeFromDocument(transfer);
      store.commit([...store.getElements(), ...canvasElements], transfer);
    },
    /** Adds elements that were never on the canvas, such as a shape drawn directly over the page. */
    addToDocument(documentElements: readonly DrawingElement[], place: DocumentPlace) {
      editor.view.dispatch(insertDrawingElements(closeHistory(editor.state.tr), documentElements, place));
    },
  };
}

export type DocumentLink = ReturnType<typeof createDocumentLink>;
