import { describe, expect, it } from 'vitest';
import { combinedBounds, elementAtPoint, elementBounds, elementsInArea, touchesElement } from './geometry';
import { line, pencil, shape, text } from './test-elements';

describe('touchesElement', () => {
  it('hits the outline of an unfilled shape but not its empty inside', () => {
    const outline = shape('box');
    expect(touchesElement(outline, { x: 0, y: 30 }, 4)).toBe(true);
    expect(touchesElement(outline, { x: 50, y: 30 }, 4)).toBe(false);
  });

  it('hits the inside of filled and labelled shapes', () => {
    expect(touchesElement(shape('box', { fill: 'blue' }), { x: 50, y: 30 }, 0)).toBe(true);
    expect(touchesElement(shape('box', { label: 'API' }), { x: 50, y: 30 }, 0)).toBe(true);
  });

  it('ignores the box corners outside an ellipse and a diamond', () => {
    for (const type of ['ellipse', 'diamond'] as const) {
      expect(touchesElement(shape('round', { type, fill: 'red' }), { x: 4, y: 4 }, 2)).toBe(false);
      expect(touchesElement(shape('round', { type, fill: 'red' }), { x: 50, y: 30 }, 2)).toBe(true);
    }
  });

  it('hits lines and freehand strokes near the stroke only', () => {
    expect(touchesElement(line('arrow'), { x: 50, y: 32 }, 4)).toBe(true);
    expect(touchesElement(line('arrow'), { x: 90, y: 10 }, 4)).toBe(false);
    expect(touchesElement(pencil('stroke'), { x: 50, y: 58 }, 4)).toBe(true);
    expect(touchesElement(pencil('stroke'), { x: 50, y: 10 }, 4)).toBe(false);
  });

  it('follows the rotation of the element', () => {
    const upright = shape('bar', { width: 100, height: 20, y: 20, angle: 90, fill: 'ink' });
    expect(touchesElement(upright, { x: 50, y: 70 }, 0)).toBe(true);
    expect(touchesElement(upright, { x: 90, y: 30 }, 0)).toBe(false);
  });
});

describe('elementAtPoint', () => {
  it('returns the topmost element', () => {
    const elements = [shape('back', { fill: 'red' }), shape('front', { fill: 'blue' })];
    expect(elementAtPoint(elements, { x: 50, y: 30 }, 2)?.id).toBe('front');
  });

  it('reaches an element inside an unfilled outline drawn on top of it', () => {
    const elements = [text('note', { x: 40, y: 20, width: 20, height: 20 }), shape('frame')];
    expect(elementAtPoint(elements, { x: 50, y: 30 }, 2)?.id).toBe('note');
  });

  it('selects an unfilled shape by its empty inside when nothing else is there', () => {
    expect(elementAtPoint([shape('frame')], { x: 50, y: 30 }, 2)?.id).toBe('frame');
    expect(elementAtPoint([shape('frame')], { x: 500, y: 30 }, 2)).toBeNull();
  });
});

describe('bounds', () => {
  it('covers the rotated element', () => {
    const bounds = elementBounds(shape('bar', { width: 100, height: 20, angle: 90 }));
    expect(bounds.width).toBeCloseTo(20);
    expect(bounds.height).toBeCloseTo(100);
  });

  it('combines several elements and is null for none', () => {
    expect(combinedBounds([shape('a'), shape('b', { x: 200, y: 100 })])).toEqual({ x: 0, y: 0, width: 300, height: 160 });
    expect(combinedBounds([])).toBeNull();
  });

  it('selects only elements completely inside the area', () => {
    const elements = [shape('inside', { x: 10, y: 10 }), shape('partial', { x: 150 })];
    expect(elementsInArea(elements, { x: 0, y: 0, width: 200, height: 200 }).map(({ id }) => id)).toEqual(['inside']);
  });
});
