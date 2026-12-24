import { z } from 'zod';

/**
 * Dofa's drawing format, used on the canvas and inside documents (apps/web/src/drawing/model/types.ts).
 * Every field is checked: drawings are rendered in other users' browsers, and a malformed one would
 * break the page of everyone the document is shared with.
 */
const MAX_COORDINATE = 1_000_000;
const MAX_POINTS = 20_000;
const MAX_TEXT_LENGTH = 10_000;
export const MAX_DRAWING_ELEMENTS = 5_000;

const coordinateSchema = z.number().min(-MAX_COORDINATE).max(MAX_COORDINATE);
const sizeSchema = z.number().min(0).max(MAX_COORDINATE);
const paintColorSchema = z.enum(['ink', 'red', 'orange', 'yellow', 'green', 'blue', 'none']);
const fontSizeSchema = z.number().min(1).max(1_000);
const fontSchema = z
  .enum(['hand', 'plex', 'arial', 'times', 'georgia', 'roboto', 'courier'])
  .optional()
  .describe('Missing in drawings made before fonts could be chosen: those are handwritten');
const elementIdSchema = z.string().min(1).max(100);

const baseFields = {
  id: elementIdSchema,
  x: coordinateSchema,
  y: coordinateSchema,
  width: sizeSchema,
  height: sizeSchema,
  angle: z.number().min(-360).max(360).describe('Clockwise rotation around the center, in degrees'),
  stroke: paintColorSchema,
  fill: paintColorSchema,
  strokeWidth: z.number().min(0.5).max(50),
  dashed: z.boolean(),
  seed: z.number().int().min(0).describe('Keeps the hand-drawn wobble the same on every render'),
};

const shapeSchema = z.strictObject({
  ...baseFields,
  type: z
    .enum([
      'rectangle',
      'diamond',
      'ellipse',
      // Figures of the library.
      'person',
      'browser',
      'phone',
      'terminal',
      'server',
      'service',
      'component',
      'container',
      'database',
      'queue',
      'bucket',
      'cloud',
      'document',
      'folder',
      'message',
      'lock',
    ])
    .describe('Basic shape or figure of the library'),
  label: z.string().max(MAX_TEXT_LENGTH),
  font: fontSchema,
  fontSize: fontSizeSchema,
});

const lineSchema = z.strictObject({
  ...baseFields,
  type: z.enum(['arrow', 'line']),
  points: z.array(z.tuple([coordinateSchema, coordinateSchema])).min(2).max(MAX_POINTS),
  startId: elementIdSchema.nullable().describe('Element the start is attached to'),
  endId: elementIdSchema.nullable().describe('Element the end is attached to'),
});

const pencilSchema = z.strictObject({
  ...baseFields,
  type: z.literal('pencil'),
  points: z
    .array(z.tuple([coordinateSchema, coordinateSchema, z.number().min(0).max(1)]))
    .min(1)
    .max(MAX_POINTS)
    .describe('x, y and pressure of each sample'),
});

const textSchema = z.strictObject({
  ...baseFields,
  type: z.literal('text'),
  text: z.string().max(MAX_TEXT_LENGTH),
  font: fontSchema,
  fontSize: fontSizeSchema,
});

const imageSchema = z.strictObject({
  ...baseFields,
  type: z.literal('image'),
  source: z
    .string()
    // The last four only come from pictures pasted on the previous canvas.
    .regex(/^data:image\/(png|jpeg|gif|webp|svg\+xml|avif|bmp|x-icon|jfif)[;,]/i, 'Only embedded images are accepted.'),
});

export const drawingElementSchema = z.discriminatedUnion('type', [
  shapeSchema,
  lineSchema,
  pencilSchema,
  textSchema,
  imageSchema,
]);

export const drawingElementsSchema = z.array(drawingElementSchema).max(MAX_DRAWING_ELEMENTS);

export type DrawingElement = z.infer<typeof drawingElementSchema>;
