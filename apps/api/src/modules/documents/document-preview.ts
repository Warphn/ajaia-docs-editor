import type { CanvasSceneRecord } from '../../db/schema.js';
import type { DrawingElement } from '../canvas/drawing.schemas.js';

/** Characters of HTML sent for a preview: more than the first page of a document of plain text. */
export const PREVIEW_HTML_LIMIT = 20_000;
/** Characters of JSON sent for the drawings around the page. */
export const PREVIEW_CANVAS_LIMIT = 60_000;
/** What can be seen around the first page, in canvas units measured from the page's top-left corner. */
const VISIBLE_AREA = { left: -800, top: -400, right: 1600, bottom: 1200 };

const HTML_TAG = /<(\/?)([a-z][a-z0-9]*)(?:"[^"]*"|'[^']*'|[^"'>])*>/gi;
const TAGS_WITHOUT_END = new Set(['br', 'hr', 'img']);

/** Splits stored HTML into its top-level blocks. It was sanitized when saved, so every tag is closed. */
export function topLevelBlocks(html: string): string[] {
  const blocks: string[] = [];
  let depth = 0;
  let blockStart = 0;
  for (const tag of html.matchAll(HTML_TAG)) {
    const [text, closingSlash, name] = tag;
    if (closingSlash) {
      depth -= 1;
    } else if (!TAGS_WITHOUT_END.has(name!.toLowerCase())) {
      depth += 1;
    }
    if (depth === 0) {
      const blockEnd = tag.index + text.length;
      blocks.push(html.slice(blockStart, blockEnd));
      blockStart = blockEnd;
    }
  }
  return blocks;
}

/** The first blocks that fit in the limit. A heavy one, such as an embedded photo, is left out. */
export function startOfDocument(html: string, limit = PREVIEW_HTML_LIMIT): string {
  const kept: string[] = [];
  let length = 0;
  for (const block of topLevelBlocks(html)) {
    if (block.length > limit) {
      continue;
    }
    length += block.length;
    if (length > limit) {
      break;
    }
    kept.push(block);
  }
  return kept.join('');
}

function isNearPage({ x, y, width, height }: DrawingElement, page: { x: number; y: number }): boolean {
  return (
    x + width >= page.x + VISIBLE_AREA.left &&
    x <= page.x + VISIBLE_AREA.right &&
    y + height >= page.y + VISIBLE_AREA.top &&
    y <= page.y + VISIBLE_AREA.bottom
  );
}

/**
 * Drawings near the first page, positioned from its corner. Scenes in the old format are only
 * converted when someone opens them, so until then their preview shows the page alone.
 */
export function canvasNearPage(scene: CanvasSceneRecord | null, limit = PREVIEW_CANVAS_LIMIT): DrawingElement[] {
  if (!scene || !('version' in scene)) {
    return [];
  }
  let length = 0;
  return scene.elements
    .filter((element) => {
      if (!isNearPage(element, scene.pagePosition)) {
        return false;
      }
      const size = JSON.stringify(element).length;
      if (length + size > limit) {
        return false;
      }
      length += size;
      return true;
    })
    .map((element) => ({ ...element, x: element.x - scene.pagePosition.x, y: element.y - scene.pagePosition.y }));
}
