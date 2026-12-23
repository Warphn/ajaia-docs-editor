/**
 * Dofa's drawing format, used on the canvas and inside documents.
 * The API validates the same shape (apps/api/src/modules/canvas/drawing.schemas.ts); the shared example
 * in /fixtures/drawing-elements.json is checked by the tests of both apps, so they cannot drift apart.
 */
export const DRAWING_COLORS = ['ink', 'red', 'orange', 'yellow', 'green', 'blue'] as const;

/** Colors are stored by name, so a drawing follows the theme instead of keeping the one it was made in. */
export type DrawingColor = (typeof DRAWING_COLORS)[number];
export type PaintColor = DrawingColor | 'none';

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

export interface ShapeElement extends ElementBase {
  type: 'rectangle' | 'diamond' | 'ellipse';
  /** Text centered inside the shape; empty when there is none. */
  label: string;
  fontSize: number;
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

export interface TextElement extends ElementBase {
  type: 'text';
  text: string;
  fontSize: number;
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
}

export function isShape(element: DrawingElement): element is ShapeElement {
  return element.type === 'rectangle' || element.type === 'diamond' || element.type === 'ellipse';
}

export function isLine(element: DrawingElement): element is LineElement {
  return element.type === 'arrow' || element.type === 'line';
}
