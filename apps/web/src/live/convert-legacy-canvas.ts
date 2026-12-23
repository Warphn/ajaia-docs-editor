import * as Y from 'yjs';
import { whenDrawingFontIsReady } from '../drawing/drawing-font';
import { convertLegacyScene, type LegacyCanvasScene } from '../drawing/legacy/convert-legacy-scene';
import { livePartsOf } from './live-document';

/**
 * Converts a canvas saved in the old format, once, in the first browser that opens the document. Two
 * browsers doing it at the same time is fine: both write the same elements under the same ids.
 */
export async function convertLegacyCanvas(liveDocument: Y.Doc) {
  const { canvas, details } = livePartsOf(liveDocument);
  const legacyScene = details.get('legacyCanvas') as LegacyCanvasScene | undefined;
  if (!legacyScene) {
    return;
  }
  // The conversion measures texts, which needs the font they will be drawn in.
  await whenDrawingFontIsReady();
  const { elements, pagePosition } = convertLegacyScene(legacyScene);
  liveDocument.transact(() => {
    elements.forEach((element, order) => canvas.set(element.id, { element, order }));
    details.set('pagePosition', pagePosition);
    details.delete('legacyCanvas');
  });
}
