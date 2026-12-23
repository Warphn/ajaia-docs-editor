import { describe, expect, it } from 'vitest';
import { sanitizeDocumentHtml } from '../lib/sanitize-html.js';
import { canvasSceneSchema } from '../modules/canvas/canvas.schemas.js';
import { RFC_DOCUMENT_HTML, WELCOME_CANVAS_SCENE, WELCOME_DOCUMENT_HTML } from './demo-content.js';

describe('demo content', () => {
  it.each([
    ['welcome', WELCOME_DOCUMENT_HTML],
    ['RFC', RFC_DOCUMENT_HTML],
  ])('only uses markup the editor supports in the %s document', (_name, contentHtml) => {
    expect(sanitizeDocumentHtml(contentHtml)).toBe(contentHtml);
  });

  it('has a welcome drawing the canvas API would accept', () => {
    expect(canvasSceneSchema.safeParse(WELCOME_CANVAS_SCENE).success).toBe(true);
  });
});
