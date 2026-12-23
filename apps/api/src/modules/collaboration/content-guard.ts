import * as Y from 'yjs';
import { z } from 'zod';
import { isEmbeddedImage, isFontFamily } from '../../lib/sanitize-html.js';
import { pagePositionSchema } from '../canvas/canvas.schemas.js';
import { drawingElementSchema, drawingElementsSchema, MAX_DRAWING_ELEMENTS } from '../canvas/drawing.schemas.js';
import { MAX_TITLE_LENGTH } from '../documents/document.schemas.js';
import { documentSchema } from './document-schema.js';
import { livePartsOf } from './live-document.js';

const canvasEntrySchema = z.strictObject({ element: drawingElementSchema, order: z.number() });
const detailSchemas: Record<string, z.ZodType> = {
  title: z.string().max(MAX_TITLE_LENGTH),
  pagePosition: pagePositionSchema,
};
const drawingIdSchema = z.string().regex(/^[\w-]{1,100}$/);

function isValidNode(node: Y.XmlElement): boolean {
  if (!(node.nodeName in documentSchema.nodes)) {
    return false;
  }
  const attributes = node.getAttributes() as Record<string, unknown>;
  if (node.nodeName === 'drawing') {
    return (
      drawingElementsSchema.safeParse(attributes.elements).success &&
      drawingIdSchema.safeParse(attributes.drawingId).success
    );
  }
  return node.nodeName !== 'image' || isEmbeddedImage(attributes.src);
}

/** Fonts are the only formatting written to the page as CSS. Links are checked by the editor itself. */
function removeInvalidFonts(text: Y.XmlText) {
  let position = 0;
  for (const { insert, attributes } of text.toDelta() as { insert: unknown; attributes?: Record<string, unknown> }[]) {
    const length = typeof insert === 'string' ? insert.length : 1;
    for (const [mark, value] of Object.entries(attributes ?? {})) {
      const fontFamily = (value as { fontFamily?: unknown } | null)?.fontFamily;
      if (fontFamily !== undefined && fontFamily !== null && !isFontFamily(fontFamily)) {
        text.format(position, length, { [mark]: null });
      }
    }
    position += length;
  }
}

/** Removes the invalid nodes among these children and everything inside them that is new. */
function removeInvalidChildren(parent: Y.XmlFragment, isNew: (node: Y.XmlElement) => boolean) {
  const children = parent.toArray();
  for (let index = children.length - 1; index >= 0; index -= 1) {
    const child = children[index];
    if (child instanceof Y.XmlText) {
      removeInvalidFonts(child);
    }
    if (!(child instanceof Y.XmlElement) || !isNew(child)) {
      continue;
    }
    if (isValidNode(child)) {
      removeInvalidChildren(child, () => true);
    } else {
      parent.delete(index);
    }
  }
}

function removeNode(node: Y.XmlElement) {
  const parent = node.parent;
  if (parent instanceof Y.XmlFragment) {
    parent.delete(parent.toArray().indexOf(node));
  }
}

/**
 * Checks what people change in a live document, because it reaches other people's browsers directly.
 * Anything the editor could not have produced is removed as soon as it arrives, before it is passed on.
 * Only what changed is checked, so typing in a long document stays cheap.
 */
export function guardContent(liveDocument: Y.Doc) {
  const { canvas, details } = livePartsOf(liveDocument);
  const guardOrigin = { source: 'local' as const };

  function removeInvalidEntries(type: unknown, keys: ReadonlySet<string | null>) {
    for (const key of keys) {
      if (type === canvas && key !== null && canvas.has(key)) {
        const entry = canvasEntrySchema.safeParse(canvas.get(key));
        if (!entry.success || entry.data.element.id !== key || canvas.size > MAX_DRAWING_ELEMENTS) {
          canvas.delete(key);
        }
      } else if (type === details && key !== null && details.has(key)) {
        // Includes the old canvas: only the server may add one, and clients may only remove it.
        if (!detailSchemas[key]?.safeParse(details.get(key)).success) {
          details.delete(key);
        }
      }
    }
  }

  liveDocument.on('afterTransaction', (transaction: Y.Transaction) => {
    if (transaction.origin === guardOrigin || transaction.changed.size === 0) {
      return;
    }
    const isNew = (node: Y.XmlElement) => {
      const { client, clock } = node._item!.id;
      return clock >= (transaction.beforeState.get(client) ?? 0);
    };
    liveDocument.transact(() => {
      transaction.changed.forEach((keys, type) => {
        removeInvalidEntries(type, keys);
        if (type instanceof Y.XmlElement && !type._item?.deleted && [...keys].some((key) => key !== null) && !isValidNode(type)) {
          removeNode(type);
        } else if (type instanceof Y.XmlText && !type._item?.deleted) {
          removeInvalidFonts(type);
        } else if (type instanceof Y.XmlFragment && !type._item?.deleted) {
          removeInvalidChildren(type, isNew);
        }
      });
    }, guardOrigin);
  });
}
