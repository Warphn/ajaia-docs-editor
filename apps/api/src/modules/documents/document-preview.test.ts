import { describe, expect, it } from 'vitest';
import { RFC_DOCUMENT_HTML, WELCOME_CANVAS_SCENE, WELCOME_DOCUMENT_HTML } from '../../db/demo-content.js';
import { sanitizeDocumentHtml } from '../../lib/sanitize-html.js';
import { canvasNearPage, startOfDocument, topLevelBlocks } from './document-preview.js';

describe('topLevelBlocks', () => {
  it('keeps nested content inside its block', () => {
    expect(topLevelBlocks('<h1>Plan</h1><ul><li><p>One<br />more</p></li></ul><hr /><p>End</p>')).toEqual([
      '<h1>Plan</h1>',
      '<ul><li><p>One<br />more</p></li></ul>',
      '<hr />',
      '<p>End</p>',
    ]);
  });

  it('is not confused by a ">" inside an attribute', () => {
    const diagram = '<div data-type="mermaid" data-source="A --> B"></div>';
    expect(topLevelBlocks(`${diagram}<p>After</p>`)).toEqual([diagram, '<p>After</p>']);
  });

  it.each([
    ['welcome', WELCOME_DOCUMENT_HTML],
    ['RFC', RFC_DOCUMENT_HTML],
    ['sanitized', sanitizeDocumentHtml('<p>1 < 2 > 0 & "quotes"</p><img src="data:image/png;base64,AA=="><p>x</p>')],
  ])('loses nothing of the %s document', (_name, html) => {
    expect(topLevelBlocks(html).join('')).toBe(html);
  });
});

describe('startOfDocument', () => {
  it('stops before the block that goes over the limit', () => {
    expect(startOfDocument('<p>one</p><p>two</p><p>three</p>', 20)).toBe('<p>one</p><p>two</p>');
  });

  it('skips a block that is too heavy by itself', () => {
    expect(startOfDocument(`<p>one</p><p>${'x'.repeat(50)}</p><p>two</p>`, 30)).toBe('<p>one</p><p>two</p>');
  });
});

describe('canvasNearPage', () => {
  const [sample] = WELCOME_CANVAS_SCENE.elements;
  const sceneWith = (position: { x: number; y: number }) => ({
    version: 2 as const,
    pagePosition: { x: 1000, y: 500 },
    elements: [{ ...sample!, ...position }],
  });

  it('measures positions from the corner of the page', () => {
    expect(canvasNearPage(sceneWith({ x: 1900, y: 540 }))).toMatchObject([{ x: 900, y: 40 }]);
  });

  it('leaves out what is far from the first page', () => {
    expect(canvasNearPage(sceneWith({ x: 1900, y: 5000 }))).toEqual([]);
  });

  it('leaves out what does not fit in the limit', () => {
    expect(canvasNearPage(sceneWith({ x: 1900, y: 540 }), 10)).toEqual([]);
  });

  it('has no drawings for an empty canvas or one in the old format', () => {
    expect(canvasNearPage(null)).toEqual([]);
    expect(canvasNearPage({ elements: [{ type: 'rectangle' }], pagePosition: { x: 0, y: 0 } })).toEqual([]);
  });
});
