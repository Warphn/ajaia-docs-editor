import type { JSONContent } from '@tiptap/core';
import { generateHTML, generateJSON } from '@tiptap/html/server';
import { prosemirrorJSONToYXmlFragment, yXmlFragmentToProsemirrorJSON } from '@tiptap/y-tiptap';
import * as Y from 'yjs';
import { sanitizeDocumentHtml } from '../../lib/sanitize-html.js';
import type { CanvasScene, StoredCanvasScene } from '../canvas/canvas.schemas.js';
import type { DrawingElement } from '../canvas/drawing.schemas.js';
import { MAX_TITLE_LENGTH } from '../documents/document.schemas.js';
import { documentExtensions, documentSchema } from './document-schema.js';

/** An element of the canvas. Elements are drawn from the lowest `order` to the highest. */
export interface CanvasEntry {
  element: DrawingElement;
  order: number;
}

/**
 * The parts of a document everyone edits together (same names in apps/web/src/live/live-document.ts):
 * - content: the text, as ProseMirror nodes;
 * - canvas: drawings around the page by element id, so people changing different shapes never collide;
 * - details: title, position of the page on the canvas, and an old canvas still to be converted.
 */
export function livePartsOf(liveDocument: Y.Doc) {
  return {
    content: liveDocument.getXmlFragment('content'),
    canvas: liveDocument.getMap<CanvasEntry>('canvas'),
    details: liveDocument.getMap<unknown>('details'),
  };
}

export interface DocumentSnapshot {
  title: string;
  contentHtml: string;
  canvasScene: StoredCanvasScene | null;
}

const DEFAULT_PAGE_POSITION = { x: 0, y: 0 };

/** The editor always keeps a paragraph at the end. Added here, or everyone opening the document would add one. */
function withLastParagraph(document: JSONContent): JSONContent {
  const blocks = document.content ?? [];
  return blocks.at(-1)?.type === 'paragraph' ? document : { ...document, content: [...blocks, { type: 'paragraph' }] };
}

/** First live version of a document that only exists as HTML: new, imported, or saved before live editing. */
export function createLiveState({ title, contentHtml, canvasScene }: DocumentSnapshot): Uint8Array {
  const liveDocument = new Y.Doc();
  const { content, canvas, details } = livePartsOf(liveDocument);
  const contentJson = generateJSON(contentHtml, documentExtensions) as JSONContent;
  prosemirrorJSONToYXmlFragment(documentSchema, withLastParagraph(contentJson), content);
  details.set('title', title);
  if (canvasScene && 'version' in canvasScene) {
    details.set('pagePosition', canvasScene.pagePosition);
    canvasScene.elements.forEach((element, order) => canvas.set(element.id, { element, order }));
  } else if (canvasScene) {
    // Converting it means measuring text in a browser: the first editor to open the document does it.
    details.set('legacyCanvas', canvasScene);
  }
  return Y.encodeStateAsUpdate(liveDocument);
}

export function isValidTitle(title: unknown): title is string {
  return typeof title === 'string' && title.trim() !== '' && title.length <= MAX_TITLE_LENGTH;
}

/** Readable copy of a live document. The title is null while someone has it empty. */
export function readLiveDocument(liveDocument: Y.Doc): {
  title: string | null;
  contentHtml: string;
  canvasScene: StoredCanvasScene;
} {
  const { content, canvas, details } = livePartsOf(liveDocument);
  const title = details.get('title');
  const contentJson = yXmlFragmentToProsemirrorJSON(content) as JSONContent;
  const entries = [...canvas.values()].sort((first, second) => first.order - second.order);
  const legacyCanvas = details.get('legacyCanvas') as StoredCanvasScene | undefined;
  const canvasScene: CanvasScene = {
    version: 2,
    elements: entries.map(({ element }) => element),
    pagePosition: (details.get('pagePosition') as CanvasScene['pagePosition'] | undefined) ?? DEFAULT_PAGE_POSITION,
  };
  return {
    title: isValidTitle(title) ? title.trim() : null,
    contentHtml: sanitizeDocumentHtml(generateHTML(contentJson, documentExtensions)),
    canvasScene: legacyCanvas ?? canvasScene,
  };
}
