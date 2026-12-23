import type { LineElement, PencilElement, ShapeElement, TextElement } from './types';

/** Builders shared by the drawing tests. */
const BASE = { x: 0, y: 0, width: 100, height: 60, angle: 0, stroke: 'ink', fill: 'none', strokeWidth: 2, dashed: false, seed: 1 } as const;

export function shape(id: string, overrides: Partial<ShapeElement> = {}): ShapeElement {
  return { ...BASE, id, type: 'rectangle', label: '', fontSize: 18, ...overrides };
}

export function line(id: string, overrides: Partial<LineElement> = {}): LineElement {
  return { ...BASE, id, type: 'arrow', points: [[0, 0], [100, 60]], startId: null, endId: null, ...overrides };
}

export function pencil(id: string, overrides: Partial<PencilElement> = {}): PencilElement {
  return { ...BASE, id, type: 'pencil', points: [[0, 0, 0.5], [50, 60, 0.5], [100, 0, 0.5]], ...overrides };
}

export function text(id: string, overrides: Partial<TextElement> = {}): TextElement {
  return { ...BASE, id, type: 'text', text: 'Hello', fontSize: 20, ...overrides };
}
