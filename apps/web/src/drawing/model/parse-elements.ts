import { DRAWING_COLORS, DRAWING_FONTS, isLine, SHAPE_TYPES, type DrawingElement } from './types';

const ELEMENT_TYPES = new Set<string>([...SHAPE_TYPES, 'arrow', 'line', 'pencil', 'text', 'image']);
const PAINT_COLORS = new Set<unknown>([...DRAWING_COLORS, 'none']);
const FONTS = new Set<unknown>([...DRAWING_FONTS, undefined]);
const NUMERIC_FIELDS = ['x', 'y', 'width', 'height', 'angle', 'strokeWidth', 'seed'] as const;

export function isDrawingElement(value: unknown): value is DrawingElement {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const element = value as Record<string, unknown>;
  if (
    typeof element.id !== 'string' ||
    !ELEMENT_TYPES.has(element.type as string) ||
    !PAINT_COLORS.has(element.stroke) ||
    !PAINT_COLORS.has(element.fill) ||
    !NUMERIC_FIELDS.every((field) => Number.isFinite(element[field]))
  ) {
    return false;
  }
  if (isLine(element as unknown as DrawingElement) || element.type === 'pencil') {
    return Array.isArray(element.points) && element.points.length > 0;
  }
  if (element.type === 'image') {
    return typeof element.source === 'string' && element.source.startsWith('data:image/');
  }
  const text = element.type === 'text' ? element.text : element.label;
  return typeof text === 'string' && Number.isFinite(element.fontSize) && FONTS.has(element.font);
}

/**
 * Reads the drawing stored in a document block. The API already validated saved documents; this guards
 * against HTML pasted from elsewhere, where a malformed drawing must not break the page.
 */
export function parseDrawingElements(json: string | null): readonly DrawingElement[] {
  try {
    const parsed: unknown = JSON.parse(json ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isDrawingElement) : [];
  } catch {
    return [];
  }
}
