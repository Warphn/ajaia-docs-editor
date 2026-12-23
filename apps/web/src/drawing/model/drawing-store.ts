import { updateAttachedLines } from './arrow-binding';
import type { DrawingElement } from './types';

/** Position of moved elements inside the document, so undo and redo can put them back there. */
export interface DocumentPlace {
  drawingId: string;
  /** Index among the document's top-level blocks. */
  blockIndex: number;
  /** Shapes added to a drawing that was already in the document, instead of creating a block. */
  isExistingDrawing: boolean;
}

/** Marks a history entry that moved elements between the canvas and the document. */
export interface TransferReference {
  direction: 'toDocument' | 'toCanvas';
  place: DocumentPlace;
  /** The moved elements in document coordinates. */
  documentElements: readonly DrawingElement[];
  /** The same elements in canvas coordinates. */
  canvasElements: readonly DrawingElement[];
}

interface ElementChange {
  id: string;
  before: DrawingElement | null;
  after: DrawingElement | null;
  index: number;
}

export interface HistoryEntry {
  changes: readonly ElementChange[];
  transfer?: TransferReference;
}

interface DrawingStoreOptions {
  /** Whether the document currently holds this element; history must not bring back a second copy. */
  isInDocument?: (elementId: string) => boolean;
  /** Makes the document follow a transfer that is being undone or redone on the canvas. */
  onReplayTransfer?: (transfer: TransferReference, direction: 'undo' | 'redo') => void;
}

const MAX_HISTORY_ENTRIES = 200;

function diffElements(before: readonly DrawingElement[], after: readonly DrawingElement[]): ElementChange[] {
  const afterById = new Map(after.map((element, index) => [element.id, { element, index }]));
  const beforeIds = new Set(before.map((element) => element.id));
  const changes: ElementChange[] = [];
  before.forEach((element, index) => {
    const next = afterById.get(element.id);
    if (next?.element !== element) {
      changes.push({ id: element.id, before: element, after: next?.element ?? null, index });
    }
  });
  after.forEach((element, index) => {
    if (!beforeIds.has(element.id)) {
      changes.push({ id: element.id, before: null, after: element, index });
    }
  });
  return changes;
}

/**
 * Elements of one drawing surface, with undo and redo.
 *
 * History stores what each gesture changed, not whole scenes: elements also come and go because of the
 * document (its own undo, for example), and replaying a full snapshot would erase or duplicate them.
 */
export function createDrawingStore(initialElements: readonly DrawingElement[], options: DrawingStoreOptions = {}) {
  let elements = updateAttachedLines(initialElements);
  let undoStack: HistoryEntry[] = [];
  let redoStack: HistoryEntry[] = [];
  const listeners = new Set<() => void>();

  function setElements(nextElements: readonly DrawingElement[]) {
    const updatedElements = updateAttachedLines(nextElements);
    if (updatedElements !== elements) {
      elements = updatedElements;
      listeners.forEach((notify) => notify());
    }
  }

  function applyChanges(changes: readonly ElementChange[], side: 'before' | 'after') {
    const targetById = new Map(changes.map((change) => [change.id, change[side]]));
    const presentIds = new Set(elements.map((element) => element.id));
    const nextElements = elements.flatMap((element) => {
      if (!targetById.has(element.id)) {
        return [element];
      }
      const target = targetById.get(element.id);
      return target ? [target] : [];
    });
    const returning = changes
      .filter((change) => change[side] && !presentIds.has(change.id) && !options.isInDocument?.(change.id))
      .sort((first, second) => first.index - second.index);
    for (const change of returning) {
      nextElements.splice(Math.min(change.index, nextElements.length), 0, change[side]!);
    }
    setElements(nextElements);
  }

  /** Replays entries until one has a visible effect; the document may have already undone some. */
  function replay(direction: 'undo' | 'redo'): boolean {
    const source = direction === 'undo' ? undoStack : redoStack;
    const destination = direction === 'undo' ? redoStack : undoStack;
    while (source.length > 0) {
      const entry = source.pop()!;
      const elementsBefore = elements;
      if (entry.transfer) {
        options.onReplayTransfer?.(entry.transfer, direction);
      }
      applyChanges(entry.changes, direction === 'undo' ? 'before' : 'after');
      destination.push(entry);
      if (diffElements(elementsBefore, elements).length > 0) {
        return true;
      }
    }
    listeners.forEach((notify) => notify());
    return false;
  }

  return {
    getElements: () => elements,
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Applies one finished gesture as a single undo step. */
    commit(nextElements: readonly DrawingElement[], transfer?: TransferReference) {
      const elementsBefore = elements;
      const attachedElements = updateAttachedLines(nextElements);
      const changes = diffElements(elementsBefore, attachedElements);
      if (changes.length === 0) {
        return;
      }
      undoStack = [...undoStack, { changes, ...(transfer && { transfer }) }].slice(-MAX_HISTORY_ENTRIES);
      redoStack = [];
      setElements(attachedElements);
    },
    /** Changes that belong to another history (the document's undo and redo). */
    applyExternally(nextElements: readonly DrawingElement[]) {
      setElements(nextElements);
    },
    undo: () => replay('undo'),
    redo: () => replay('redo'),
  };
}

export type DrawingStore = ReturnType<typeof createDrawingStore>;
