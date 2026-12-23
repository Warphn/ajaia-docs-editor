import { useCallback, useRef, useSyncExternalStore } from 'react';
import type { UndoManager } from 'yjs';

export interface UndoHistory {
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
}

const HISTORY_EVENTS = ['stack-item-added', 'stack-item-popped', 'stack-cleared'] as const;

/** Undo and redo of everything this person did in the document, for toolbar buttons. */
export function useUndoHistory(undoManager: UndoManager): UndoHistory {
  const subscribe = useCallback(
    (listener: () => void) => {
      HISTORY_EVENTS.forEach((eventName) => undoManager.on(eventName, listener));
      return () => HISTORY_EVENTS.forEach((eventName) => undoManager.off(eventName, listener));
    },
    [undoManager],
  );
  const canUndo = useSyncExternalStore(subscribe, () => undoManager.undoStack.length > 0);
  const canRedo = useSyncExternalStore(subscribe, () => undoManager.redoStack.length > 0);
  const actions = useRef({ undo: () => void undoManager.undo(), redo: () => void undoManager.redo() });
  return { canUndo, canRedo, ...actions.current };
}
