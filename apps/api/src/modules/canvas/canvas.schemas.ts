import { z } from 'zod';
import { drawingElementsSchema } from './drawing.schemas.js';

/** Request size cap for canvas saves; freehand strokes and old pasted images make scenes grow quickly. */
export const MAX_CANVAS_BODY_BYTES = 5 * 1024 * 1024;

const pagePositionSchema = z
  .object({ x: z.number(), y: z.number() })
  .describe('Top-left corner of the document page in canvas coordinates');

export const canvasSceneSchema = z
  .strictObject({
    version: z.literal(2).describe('Format version'),
    elements: drawingElementsSchema.describe('Shapes, lines, freehand strokes and texts, from back to front'),
    pagePosition: pagePositionSchema,
  })
  .describe('Canvas around the document page');

/**
 * Scenes saved before the native canvas, in Excalidraw's format. They are only returned: the web app
 * converts them when the document opens and saves the new format on the first edit.
 */
const legacyCanvasSceneSchema = z
  .object({
    elements: z.array(z.record(z.string(), z.unknown())),
    files: z.record(z.string(), z.record(z.string(), z.unknown())).default({}),
    pagePosition: pagePositionSchema,
  })
  .describe('Canvas saved before version 2 (Excalidraw elements)');

const revisionSchema = z.string().nullable();

export const saveCanvasBodySchema = canvasSceneSchema.extend({
  baseRevision: revisionSchema.describe('Revision the client last loaded or saved; null if there was no canvas yet'),
});

export const canvasResponseSchema = z.object({
  scene: z
    .union([canvasSceneSchema, legacyCanvasSceneSchema])
    .nullable()
    .describe('null until something is drawn or the page is moved'),
  revision: revisionSchema.describe('Identifies the stored scene. Send it back on save to detect concurrent edits'),
});

export type SaveCanvasBody = z.infer<typeof saveCanvasBodySchema>;
export type CanvasScene = z.infer<typeof canvasSceneSchema>;
export type LegacyCanvasScene = z.infer<typeof legacyCanvasSceneSchema>;
export type StoredCanvasScene = CanvasScene | LegacyCanvasScene;
