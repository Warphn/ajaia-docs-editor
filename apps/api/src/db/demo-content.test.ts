import { describe, expect, it } from 'vitest';
import { sanitizeDocumentHtml } from '../lib/sanitize-html.js';
import { canvasSceneSchema } from '../modules/canvas/canvas.schemas.js';
import {
  ARCHITECTURE_CANVAS_SCENE,
  ARCHITECTURE_DOCUMENT_HTML,
  ON_CALL_HANDBOOK_HTML,
  POSTMORTEM_DOCUMENT_HTML,
  RELEASE_CHECKLIST_HTML,
  RFC_DOCUMENT_HTML,
  WELCOME_CANVAS_SCENE,
  WELCOME_DOCUMENT_HTML,
} from './demo-content.js';

describe('demo content', () => {
  it.each([
    ['welcome', WELCOME_DOCUMENT_HTML],
    ['RFC', RFC_DOCUMENT_HTML],
    ['architecture', ARCHITECTURE_DOCUMENT_HTML],
    ['postmortem', POSTMORTEM_DOCUMENT_HTML],
    ['release checklist', RELEASE_CHECKLIST_HTML],
    ['on-call handbook', ON_CALL_HANDBOOK_HTML],
  ])('only uses markup the editor supports in the %s document', (_name, contentHtml) => {
    expect(sanitizeDocumentHtml(contentHtml)).toBe(contentHtml);
  });

  it.each([
    ['welcome', WELCOME_CANVAS_SCENE],
    ['architecture', ARCHITECTURE_CANVAS_SCENE],
  ])('has a %s canvas the API would accept', (_name, scene) => {
    expect(canvasSceneSchema.safeParse(scene).success).toBe(true);
  });
});
