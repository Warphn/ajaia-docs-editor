import { describe, expect, it } from 'vitest';
import { layoutLabel, wrapText, measureTextWidth } from './text-layout';
import { line, shape, text } from './test-elements';
import { MIN_ELEMENT_SIZE, normalizeOrigin, resizeBounds, resizeElements, translateElements } from './transform';
import type { LineElement, ShapeElement, TextElement } from './types';

const BOUNDS = { x: 0, y: 0, width: 100, height: 50 };

describe('resizeBounds', () => {
  it('keeps the opposite corner in place', () => {
    expect(resizeBounds(BOUNDS, 'nw', { x: -20, y: 10 }, false)).toEqual({ x: -20, y: 10, width: 120, height: 40 });
  });

  it('changes one side with an edge handle', () => {
    expect(resizeBounds(BOUNDS, 'e', { x: 150, y: 999 }, false)).toEqual({ x: 0, y: 0, width: 150, height: 50 });
  });

  it('never collapses or flips the selection', () => {
    expect(resizeBounds(BOUNDS, 'se', { x: -500, y: -500 }, false)).toMatchObject({ width: MIN_ELEMENT_SIZE, height: MIN_ELEMENT_SIZE });
  });

  it('keeps proportions when asked', () => {
    expect(resizeBounds(BOUNDS, 'se', { x: 200, y: 60 }, true)).toEqual({ x: 0, y: 0, width: 200, height: 100 });
  });
});

describe('resizeElements', () => {
  const double = { x: 0, y: 0, width: 200, height: 120 };

  it('scales position, size and line points together', () => {
    const elements = [shape('box', { x: 50, width: 50 }), line('arrow')];
    const [box, arrow] = resizeElements(elements, { x: 0, y: 0, width: 100, height: 60 }, double);
    expect(box).toMatchObject({ x: 100, width: 100, height: 120 });
    expect((arrow as LineElement).points).toEqual([[0, 0], [200, 120]]);
  });

  it('scales the font of a text', () => {
    const [resized] = resizeElements([text('note')], { x: 0, y: 0, width: 100, height: 60 }, double);
    expect((resized as TextElement).fontSize).toBe(40);
  });

  it('keeps a flat line valid', () => {
    const flat = line('arrow', { height: 0, points: [[0, 0], [100, 0]] });
    const [resized] = resizeElements([flat], { x: 0, y: 0, width: 100, height: 0 }, { x: 0, y: 0, width: 200, height: 0 });
    expect((resized as LineElement).points).toEqual([[0, 0], [200, 0]]);
  });

  it('does not let a shape get shorter than its label', () => {
    const labelled = shape('box', { label: 'one two three four five six' });
    const [resized] = resizeElements([labelled], BOUNDS, { x: 0, y: 0, width: 60, height: 10 });
    expect(resized!.height).toBeCloseTo(layoutLabel(resized as ShapeElement).requiredHeight, 1);
  });
});

describe('normalizeOrigin', () => {
  it('moves the drawing to (0, 0) and reports how far', () => {
    const { elements, offset } = normalizeOrigin([shape('a', { x: 30, y: 40 }), shape('b', { x: 10, y: 90 })]);
    expect(offset).toEqual({ x: 10, y: 40 });
    expect(elements.map(({ x, y }) => [x, y])).toEqual([[20, 0], [0, 50]]);
  });

  it('returns the same elements when they already start at the origin', () => {
    const elements = [shape('a')];
    expect(normalizeOrigin(elements).elements).toBe(elements);
  });
});

it('keeps line points untouched when moving, so the stroke is not computed again', () => {
  const arrow = line('arrow');
  const [moved] = translateElements([arrow], 5, 5);
  expect((moved as LineElement).points).toBe(arrow.points);
});

describe('wrapText', () => {
  const format = { fontSize: 20 };

  it('breaks between words and keeps the line breaks the author typed', () => {
    expect(wrapText('one two three\nfour', measureTextWidth('one two', format), format)).toEqual(['one two', 'three', 'four']);
  });

  it('splits a word longer than the line', () => {
    expect(wrapText('abcdef', measureTextWidth('abc', format), format)).toEqual(['abc', 'def']);
  });
});
