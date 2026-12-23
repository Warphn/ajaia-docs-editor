import * as Y from 'yjs';
import { updateAttachedLines } from '../drawing/model/arrow-binding';
import { isDrawingElement } from '../drawing/model/parse-elements';
import type { DrawingElement } from '../drawing/model/types';
import { asOneUndoStep, CANVAS_CHANGE, livePartsOf, type CanvasEntry } from './live-document';

const byOrder = ([firstId, first]: [string, CanvasEntry], [secondId, second]: [string, CanvasEntry]) =>
  first.order - second.order || (firstId < secondId ? -1 : 1);

/**
 * The drawings around the page. Each element is stored on its own, so people changing different ones
 * at the same time both keep their change; for the same element, the last change wins.
 */
export function createCanvasStore(liveDocument: Y.Doc, undoManager: Y.UndoManager) {
  const { canvas } = livePartsOf(liveDocument);
  const listeners = new Set<() => void>();
  let elements = readElements();

  function readElements(): readonly DrawingElement[] {
    const storedElements = [...canvas.entries()].sort(byOrder).map(([, { element }]) => element);
    // Someone may have moved a shape while its arrow was being changed elsewhere.
    return updateAttachedLines(storedElements.filter(isDrawingElement));
  }

  canvas.observe(() => {
    elements = readElements();
    listeners.forEach((notify) => notify());
  });

  /** Stores only what differs from the current elements. Whatever others changed meanwhile stays. */
  function write(nextElements: readonly DrawingElement[]) {
    const currentById = new Map(elements.map((element) => [element.id, element]));
    const attachedElements = updateAttachedLines(nextElements);
    const nextIds = new Set(attachedElements.map(({ id }) => id));
    let highestOrder = Math.max(-1, ...[...canvas.values()].map(({ order }) => order));
    liveDocument.transact(() => {
      currentById.forEach((_element, id) => !nextIds.has(id) && canvas.delete(id));
      for (const element of attachedElements) {
        if (currentById.get(element.id) !== element) {
          const order = canvas.get(element.id)?.order ?? (highestOrder += 1);
          canvas.set(element.id, { element, order });
        }
      }
    }, CANVAS_CHANGE);
  }

  return {
    getElements: () => elements,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Applies one finished gesture as a single undo step. */
    commit: (nextElements: readonly DrawingElement[]) => asOneUndoStep(undoManager, () => write(nextElements)),
    /** Part of a larger undo step, such as a move between canvas and document. */
    add: (addedElements: readonly DrawingElement[]) => write([...elements, ...addedElements]),
    remove: (removedIds: ReadonlySet<string>) => write(elements.filter(({ id }) => !removedIds.has(id))),
  };
}

export type CanvasStore = ReturnType<typeof createCanvasStore>;
