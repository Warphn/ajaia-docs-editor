import * as Y from 'yjs';
import type { DrawingElement } from '../drawing/model/types';
import { livePartsOf } from './live-document';

export function drawingsIn(parent: Y.XmlFragment): Y.XmlElement[] {
  return parent.toArray().flatMap((child) => {
    if (!(child instanceof Y.XmlElement)) {
      return [];
    }
    return child.nodeName === 'drawing' ? [child] : drawingsIn(child);
  });
}

/** Undoing on both sides can bring the same drawing back twice, and moving one would then pick the other. */
function giveUniqueId(drawing: Y.XmlElement, seenDrawingIds: Set<string>) {
  const drawingId = drawing.getAttribute('drawingId') ?? '';
  if (seenDrawingIds.has(drawingId)) {
    drawing.setAttribute('drawingId', crypto.randomUUID());
  }
  seenDrawingIds.add(drawingId);
}

/**
 * A shape lives in one place: on the canvas or in one drawing of the document. When two people move
 * the same one at the same moment, or undo brings one back, it can be in both. The first in the
 * document wins. The API applies the same rule whenever it saves (`resolve-duplicates.ts` there).
 */
export function resolveDuplicates(liveDocument: Y.Doc) {
  const { content, canvas } = livePartsOf(liveDocument);
  const seenIds = new Set<string>();
  const seenDrawingIds = new Set<string>();
  liveDocument.transact(() => {
    for (const drawing of drawingsIn(content)) {
      // Undo can bring a drawing back without its shapes when someone else changed them since.
      const elements = drawing.getAttribute('elements') as unknown as DrawingElement[] | undefined;
      const uniqueElements = (elements ?? []).filter(({ id }) => !seenIds.has(id));
      uniqueElements.forEach(({ id }) => seenIds.add(id));
      if (!elements || (elements.length > 0 && uniqueElements.length === 0)) {
        const parent = drawing.parent as Y.XmlFragment;
        parent.delete(parent.toArray().indexOf(drawing));
      } else if (uniqueElements.length < elements.length) {
        drawing.setAttribute('elements', uniqueElements as never);
      }
      if (uniqueElements.length > 0) {
        giveUniqueId(drawing, seenDrawingIds);
      }
    }
    seenIds.forEach((id) => canvas.has(id) && canvas.delete(id));
  });
}
