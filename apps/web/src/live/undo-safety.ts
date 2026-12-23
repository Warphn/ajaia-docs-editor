import * as Y from 'yjs';
import type { DrawingElement } from '../drawing/model/types';
import { livePartsOf } from './live-document';
import { createPageDetails } from './page-details';
import { drawingsIn, resolveDuplicates } from './resolve-duplicates';

type ElementsById = ReadonlyMap<string, DrawingElement>;

/** Which drawing elements exist only since a step, and which stopped existing with it. */
interface StepEffect {
  created: Set<string>;
  deleted: Set<string>;
}

const STEP_EFFECT = 'elementsEffect';
/** Space between the page and elements that return to the canvas without having been there before. */
const PAGE_GAP = 40;

function elementsInContent(content: Y.XmlFragment): DrawingElement[] {
  return drawingsIn(content).flatMap((drawing) => (drawing.getAttribute('elements') ?? []) as unknown as DrawingElement[]);
}

/** Adds what one more change did to the effect of a step. Moving an element does neither. */
function recordEffect({ created, deleted }: StepEffect, before: ElementsById, after: ElementsById) {
  for (const id of after.keys()) {
    if (!before.has(id) && !deleted.delete(id)) {
      created.add(id);
    }
  }
  for (const id of before.keys()) {
    if (!after.has(id) && !created.delete(id)) {
      deleted.add(id);
    }
  }
}

/**
 * Makes sure undo and redo never lose a drawing. Undoing may only remove what the step created, and
 * redoing only what it deleted. Yjs alone does not guarantee that: it skips the parts of a step that
 * someone else has changed since, so a shape could leave the document without returning to the canvas,
 * or disappear with a drawing it was added to by another person. Such elements return to the canvas.
 */
export function keepElementsOnUndo(liveDocument: Y.Doc, undoManager: Y.UndoManager) {
  const { content, canvas } = livePartsOf(liveDocument);
  const pageDetails = createPageDetails(liveDocument);
  const lastSeenOnCanvas = new Map<string, DrawingElement>();
  let elementsBefore: ElementsById = new Map();
  let elementsNow = readElements();

  function readElements(): ElementsById {
    canvas.forEach(({ element }, id) => lastSeenOnCanvas.set(id, element));
    return new Map([...elementsInContent(content), ...[...canvas.values()].map(({ element }) => element)].map((element) => [element.id, element]));
  }

  function returnToCanvas(element: DrawingElement): DrawingElement {
    const { x, y } = pageDetails.getPagePosition();
    return lastSeenOnCanvas.get(element.id) ?? { ...element, x: x - element.width - PAGE_GAP, y: y + element.y };
  }

  const recordStep = ({ stackItem }: { stackItem: { meta: Map<unknown, unknown> } }) => {
    const replayedStep = undoManager.currStackItem;
    if (replayedStep) {
      // Undoing a step creates the one that redoes it, which is still about the same change.
      stackItem.meta.set(STEP_EFFECT, replayedStep.meta.get(STEP_EFFECT));
      return;
    }
    const effect = (stackItem.meta.get(STEP_EFFECT) as StepEffect | undefined) ?? { created: new Set(), deleted: new Set() };
    recordEffect(effect, elementsNow, readElements());
    stackItem.meta.set(STEP_EFFECT, effect);
  };
  undoManager.on('stack-item-added', recordStep);
  undoManager.on('stack-item-updated', recordStep);

  // Runs after the undo manager has recorded the same change.
  liveDocument.on('afterTransaction', ({ changed }: Y.Transaction) => {
    elementsBefore = elementsNow;
    // Typing is by far the most common change and never touches a drawing.
    const isOnlyText = [...changed.keys()].every((type) => (type as unknown) instanceof Y.XmlText);
    if (!isOnlyText) {
      elementsNow = readElements();
    }
  });

  undoManager.on('stack-item-popped', ({ stackItem, type }) => {
    const effect = stackItem.meta.get(STEP_EFFECT) as StepEffect | undefined;
    const mayDisappear = type === 'undo' ? effect?.created : effect?.deleted;
    const lostElements = [...elementsBefore.values()].filter(({ id }) => !elementsNow.has(id) && !mayDisappear?.has(id));
    // The opposite also happens: a shape comes back to one place without leaving the other.
    resolveDuplicates(liveDocument);
    if (lostElements.length === 0) {
      return;
    }
    const highestOrder = Math.max(-1, ...[...canvas.values()].map(({ order }) => order));
    liveDocument.transact(() => {
      lostElements.forEach((element, index) =>
        canvas.set(element.id, { element: returnToCanvas(element), order: highestOrder + 1 + index }),
      );
    });
  });
}
