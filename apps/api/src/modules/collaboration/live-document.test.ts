import { readFileSync } from 'node:fs';
import * as Y from 'yjs';
import { describe, expect, it } from 'vitest';
import { RFC_DOCUMENT_HTML, WELCOME_CANVAS_SCENE, WELCOME_DOCUMENT_HTML } from '../../db/demo-content.js';
import { DOCUMENT_TEMPLATES } from '../templates/template-catalog.js';
import type { StoredCanvasScene } from '../canvas/canvas.schemas.js';
import { createLiveState, livePartsOf, readLiveDocument } from './live-document.js';

// A document with everything the editor supports, also read by the web app's tests.
const EXAMPLE = JSON.parse(
  readFileSync(new URL('../../../../../fixtures/live-document.json', import.meta.url), 'utf8'),
) as { title: string; contentHtml: string; canvasScene: StoredCanvasScene; state: string };

function open(state: Uint8Array): Y.Doc {
  const liveDocument = new Y.Doc();
  Y.applyUpdate(liveDocument, state);
  return liveDocument;
}

describe('live document', () => {
  it('reads the example shared with the web app', () => {
    const { title, contentHtml, canvasScene } = EXAMPLE;
    expect(readLiveDocument(open(Buffer.from(EXAMPLE.state, 'base64')))).toEqual({ title, contentHtml, canvasScene });
  });

  it('keeps title, text and drawings when a stored document becomes live', () => {
    const { title, contentHtml, canvasScene } = EXAMPLE;
    const state = createLiveState({ title, contentHtml, canvasScene });
    expect(readLiveDocument(open(state))).toEqual({ title, contentHtml, canvasScene });
  });

  it.each<[string, string]>([
    ['welcome document', WELCOME_DOCUMENT_HTML],
    ['RFC', RFC_DOCUMENT_HTML],
    ...DOCUMENT_TEMPLATES.map(({ id, contentHtml }): [string, string] => [`template ${id}`, contentHtml]),
  ])('loses nothing of the %s', (_name, contentHtml) => {
    const convert = (html: string) =>
      readLiveDocument(open(createLiveState({ title: 'Title', contentHtml: html, canvasScene: null }))).contentHtml;
    const converted = convert(contentHtml);
    const textOf = (html: string) => html.replace(/<(?:"[^"]*"|[^>"])*>/g, '');
    expect(textOf(converted)).toBe(textOf(contentHtml));
    expect(convert(converted)).toBe(converted);
  });

  it('starts an empty document with a paragraph, so two people do not each add their own', () => {
    const liveDocument = open(createLiveState({ title: 'Title', contentHtml: '', canvasScene: null }));
    expect(livePartsOf(liveDocument).content.toString()).toBe('<paragraph></paragraph>');
  });

  it('keeps an old canvas untouched until a browser converts it', () => {
    const legacyScene = { elements: [{ id: 'old', type: 'rectangle' }], files: {}, pagePosition: { x: 4, y: 2 } };
    const liveDocument = open(createLiveState({ title: 'Title', contentHtml: '', canvasScene: legacyScene }));
    expect(readLiveDocument(liveDocument).canvasScene).toEqual(legacyScene);

    livePartsOf(liveDocument).details.delete('legacyCanvas');
    expect(readLiveDocument(liveDocument).canvasScene).toEqual({ version: 2, elements: [], pagePosition: { x: 0, y: 0 } });
  });

  it('keeps the order of the drawings', () => {
    const state = createLiveState({ title: 'Title', contentHtml: '', canvasScene: WELCOME_CANVAS_SCENE });
    expect(readLiveDocument(open(state)).canvasScene).toEqual(WELCOME_CANVAS_SCENE);
  });
});
