import { DEFAULT_STYLE } from '../drawing/model/create-element';
import type { Bounds, DrawingElement, LineElement, PaintColor, Point, ShapeElement, ShapeType } from '../drawing/model/types';

const { font, stroke, strokeWidth, dashed } = DEFAULT_STYLE;

/** Seeds are fixed, so the sketch wobbles the same way on every visit. */
function shape(id: string, type: ShapeType, bounds: Bounds, label: string, fill: PaintColor, seed: number): ShapeElement {
  return { id, type, ...bounds, label, fill, seed, font, fontSize: 18, stroke, strokeWidth, dashed, angle: 0 };
}

function arrow(id: string, start: Point, length: number, [startId, endId]: [string, string], seed: number): LineElement {
  const points = [[0, 0], [length, 0]] as const;
  return { id, type: 'arrow', ...start, width: length, height: 0, points, startId, endId, fill: 'none', seed, stroke, strokeWidth, dashed, angle: 0 };
}

/** A service that queues its orders: what the page beside it is about. */
export const HERO_SKETCH: readonly DrawingElement[] = [
  shape('hero-checkout', 'service', { x: 4, y: 484, width: 128, height: 84 }, 'Checkout', 'blue', 11),
  arrow('hero-sends', { x: 138, y: 526 }, 30, ['hero-checkout', 'hero-orders'], 12),
  shape('hero-orders', 'queue', { x: 174, y: 489, width: 124, height: 74 }, 'orders', 'yellow', 13),
  arrow('hero-stores', { x: 304, y: 526 }, 30, ['hero-orders', 'hero-payments'], 14),
  shape('hero-payments', 'database', { x: 340, y: 474, width: 106, height: 104 }, 'Payments', 'green', 15),
];
