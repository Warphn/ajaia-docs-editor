/**
 * Dofa's drawing format, used on the canvas and inside documents.
 * The API validates the same shape (apps/api/src/modules/canvas/drawing.schemas.ts); the shared example
 * in /fixtures/drawing-elements.json is checked by the tests of both apps, so they cannot drift apart.
 */
export const DRAWING_COLORS = ['ink', 'red', 'orange', 'yellow', 'green', 'blue'] as const;

/** Colors are stored by name, so a drawing follows the theme instead of keeping the one it was made in. */
export type DrawingColor = (typeof DRAWING_COLORS)[number];
export type PaintColor = DrawingColor | 'none';

/** Stored by name; each app decides which font file or family that is (fonts.ts). */
export const DRAWING_FONTS = ['hand', 'plex', 'arial', 'times', 'georgia', 'roboto', 'courier'] as const;
export type DrawingFont = (typeof DRAWING_FONTS)[number];

/** Pictures of the library (figures.ts): shapes with a label, like the basic ones. */
export const FIGURE_TYPES = [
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
] as const;
export type FigureType = (typeof FIGURE_TYPES)[number];

export const SHAPE_TYPES = ['rectangle', 'diamond', 'ellipse', ...FIGURE_TYPES] as const;
export type ShapeType = (typeof SHAPE_TYPES)[number];

export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Vertex of an arrow or line, relative to the element's top-left corner. */
export type LinePoint = readonly [x: number, y: number];
/** Freehand sample, relative to the element's top-left corner; pressure goes from 0 to 1. */
export type PencilPoint = readonly [x: number, y: number, pressure: number];

interface ElementBase extends Bounds {
  id: string;
  /** Clockwise rotation around the center, in degrees. Shown and kept, but not editable yet. */
  angle: number;
  stroke: PaintColor;
  fill: PaintColor;
  strokeWidth: number;
  dashed: boolean;
  /** Makes the hand-drawn wobble the same on every render. */
  seed: number;
}

export interface TextFormat {
  /** Missing in drawings made before fonts could be chosen: those are handwritten. */
  font?: DrawingFont;
  fontSize: number;
}

export interface ShapeElement extends ElementBase, TextFormat {
  type: ShapeType;
  /** Text centered inside the shape; empty when there is none. */
  label: string;
}

export interface LineElement extends ElementBase {
  type: 'arrow' | 'line';
  points: readonly LinePoint[];
  /** Elements the ends are attached to: moving them moves the line. */
  startId: string | null;
  endId: string | null;
}

export interface PencilElement extends ElementBase {
  type: 'pencil';
  points: readonly PencilPoint[];
}

export interface TextElement extends ElementBase, TextFormat {
  type: 'text';
  text: string;
}

/** Only comes from drawings made before the native canvas. */
export interface ImageElement extends ElementBase {
  type: 'image';
  /** data:image/… URI. */
  source: string;
}

export type DrawingElement = ShapeElement | LineElement | PencilElement | TextElement | ImageElement;

export const SCENE_VERSION = 2;

/** Elements are listed from back to front. */
export interface DrawingScene {
  version: typeof SCENE_VERSION;
  elements: readonly DrawingElement[];
  /** Top-left corner of the document page in canvas coordinates. */
  pagePosition: Point;
}

/** Look applied to the next element drawn, or to the selected ones. */
export interface DrawingStyle {
  stroke: DrawingColor;
  fill: PaintColor;
  strokeWidth: number;
  dashed: boolean;
  font: DrawingFont;
  fontSize: number;
}

const SHAPE_TYPE_NAMES: ReadonlySet<string> = new Set(SHAPE_TYPES);

export function isShapeType(type: string): type is ShapeType {
  return SHAPE_TYPE_NAMES.has(type);
}

export function isShape(element: DrawingElement): element is ShapeElement {
  return isShapeType(element.type);
}

/** Elements whose font can be changed, whether or not they have a text yet. */
export function holdsText(element: DrawingElement): element is ShapeElement | TextElement {
  return element.type === 'text' || isShape(element);
}

export function isLine(element: DrawingElement): element is LineElement {
  return element.type === 'arrow' || element.type === 'line';
}
