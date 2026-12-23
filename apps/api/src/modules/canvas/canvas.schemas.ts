import { z } from 'zod';
import { drawingElementsSchema } from './drawing.schemas.js';

export const pagePositionSchema = z.strictObject({ x: z.number(), y: z.number() });

/** Canvas around the document page: shapes, lines, freehand strokes and texts, from back to front. */
export const canvasSceneSchema = z.strictObject({
  version: z.literal(2),
  elements: drawingElementsSchema,
  /** Top-left corner of the document page in canvas coordinates. */
  pagePosition: pagePositionSchema,
});

export type CanvasScene = z.infer<typeof canvasSceneSchema>;

/** Canvas saved before version 2, in Excalidraw's format. The web app converts it when it opens. */
export interface LegacyCanvasScene {
  elements: Record<string, unknown>[];
  files?: Record<string, Record<string, unknown>>;
  pagePosition: { x: number; y: number };
}

export type StoredCanvasScene = CanvasScene | LegacyCanvasScene;
