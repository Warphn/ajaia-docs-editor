import type { DrawingElement } from './types';

/**
 * The canvas and the document are saved by separate requests, so moving a drawing between them could
 * lose it if only one arrived. These rules keep every element in at least one saved place:
 *
 * - the canvas keeps saving an element that left until the document holding it is saved;
 * - the document waits for the canvas before saving without an element that moved there.
 *
 * The canvas never waits, so the two cannot block each other. The worst case is a duplicate, which
 * `withoutDocumentElements` resolves on the next load.
 */
export function elementsToSaveOnCanvas(state: {
  canvasElements: readonly DrawingElement[];
  savedCanvasElements: readonly DrawingElement[];
  documentIds: ReadonlySet<string>;
  savedDocumentIds: ReadonlySet<string>;
}): readonly DrawingElement[] {
  const canvasIds = new Set(state.canvasElements.map((element) => element.id));
  const inTransit = state.savedCanvasElements.filter(
    ({ id }) => !canvasIds.has(id) && state.documentIds.has(id) && !state.savedDocumentIds.has(id),
  );
  return inTransit.length === 0 ? state.canvasElements : [...inTransit, ...state.canvasElements];
}

export function mustDocumentWaitForCanvas(state: {
  canvasElements: readonly DrawingElement[];
  savedCanvasElements: readonly DrawingElement[];
  documentIds: ReadonlySet<string>;
  savedDocumentIds: ReadonlySet<string>;
}): boolean {
  const savedCanvasIds = new Set(state.savedCanvasElements.map((element) => element.id));
  return state.canvasElements.some(
    ({ id }) => state.savedDocumentIds.has(id) && !state.documentIds.has(id) && !savedCanvasIds.has(id),
  );
}

/** Each element lives in one place; when both hold it, the document wins. */
export function withoutDocumentElements(
  canvasElements: readonly DrawingElement[],
  documentIds: ReadonlySet<string>,
): readonly DrawingElement[] {
  return canvasElements.some(({ id }) => documentIds.has(id))
    ? canvasElements.filter(({ id }) => !documentIds.has(id))
    : canvasElements;
}
