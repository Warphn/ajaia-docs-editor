import { describe, expect, it } from 'vitest';
import exampleElements from '../../../../../fixtures/drawing-elements.json';
import { createLine, createPencil, createShape, createText, DEFAULT_STYLE, duplicateElements, restyleElement, simplifyStroke } from './create-element';
import { FIGURES } from './figures';
import { parseDrawingElements } from './parse-elements';
import { shapePaths } from './shape-paths';
import { line, shape, text } from './test-elements';
import { FIGURE_TYPES, type DrawingElement, type LineElement, type PencilPoint } from './types';

describe('shapePaths', () => {
  it('draws the same wobble on every render', () => {
    expect(shapePaths(shape('box'))).toEqual(shapePaths(shape('box')));
    expect(shapePaths(shape('box', { seed: 2 }))).not.toEqual(shapePaths(shape('box')));
  });

  it('paints the background only when the shape has a fill', () => {
    expect(shapePaths(shape('box')).map(({ paint }) => paint)).not.toContain('fill');
    expect(shapePaths(shape('box', { fill: 'red' }))[0]!.paint).toBe('fill');
  });

  it('adds a head to arrows but not to lines', () => {
    expect(shapePaths(line('arrow')).length).toBe(shapePaths(line('line', { type: 'line' })).length + 1);
  });

  it.each(exampleElements)('produces finite coordinates for $type', (element) => {
    expect(shapePaths(element as unknown as DrawingElement).map(({ d }) => d).join(' ')).not.toMatch(/NaN|Infinity|undefined/);
  });

  it.each(FIGURE_TYPES)('draws the figure %s inside its box', (type) => {
    const { width, height } = FIGURES[type].size;
    const elements = [shape('usual', { type, width, height, fill: 'blue' }), shape('tiny', { type, width: 8, height: 8 })];
    for (const element of elements) {
      const path = shapePaths(element).map(({ d }) => d).join(' ');
      expect(path).not.toMatch(/NaN|Infinity|undefined/);
      const coordinates = [...path.replaceAll(/A [\d.]+ [\d.]+ \d \d \d/g, '').matchAll(/-?\d+(\.\d+)?/g)].map(([value]) => Number(value));
      // The hand-drawn wobble goes a little over the edges.
      expect(Math.max(...coordinates)).toBeLessThan(Math.max(element.width, element.height) + 12);
      expect(Math.min(...coordinates)).toBeGreaterThan(-12);
    }
  });

  it('survives a zero-length arrow', () => {
    const paths = shapePaths(line('dot', { width: 0, height: 0, points: [[0, 0], [0, 0]] }));
    expect(paths.map(({ d }) => d).join(' ')).not.toMatch(/NaN|Infinity/);
  });
});

describe('creating elements', () => {
  it('accepts drags in any direction', () => {
    expect(createShape('ellipse', { x: 50, y: 40 }, { x: 10, y: 60 }, DEFAULT_STYLE)).toMatchObject({ x: 10, y: 40, width: 40, height: 20 });
    expect(createLine('arrow', { x: 50, y: 40 }, { x: 10, y: 60 }, DEFAULT_STYLE)).toMatchObject({ x: 10, y: 40, points: [[40, 0], [0, 20]] });
  });

  it('keeps only the samples that shape a freehand stroke', () => {
    const samples: PencilPoint[] = Array.from({ length: 50 }, (_, index) => [index, 0, 0.5]);
    expect(simplifyStroke(samples)).toEqual([[0, 0, 0.5], [49, 0, 0.5]]);
    expect(simplifyStroke([...samples, [49, 50, 0.5]])).toHaveLength(3);
  });

  it('stores freehand points relative to the stroke', () => {
    expect(createPencil([[10, 20, 0.5], [30, 60, 0.5]], DEFAULT_STYLE)).toMatchObject({ x: 10, y: 20, width: 20, height: 40, points: [[0, 0, 0.5], [20, 40, 0.5]] });
  });

  it('keeps copied arrows attached only to shapes copied with them', () => {
    const [box, arrow] = duplicateElements([shape('a'), line('arrow', { startId: 'a', endId: 'not-copied' })]);
    expect(box!.id).not.toBe('a');
    expect(arrow as LineElement).toMatchObject({ startId: box!.id, endId: null });
  });

  it('does not give a background to texts and lines', () => {
    const change = { fill: 'blue', stroke: 'red' } as const;
    const restyled = [shape('a'), text('b'), line('c')].map((element) => restyleElement(element, change));
    expect(restyled.map(({ fill, stroke }) => [fill, stroke])).toEqual([['blue', 'red'], ['none', 'red'], ['none', 'red']]);
  });

  it('sizes a text by its lines', () => {
    expect(createText('a\nb', { x: 0, y: 0 }, { ...DEFAULT_STYLE, fontSize: 20 }).height).toBe(50);
  });

  it('writes with the chosen font and size', () => {
    const style = { ...DEFAULT_STYLE, font: 'georgia', fontSize: 28 } as const;
    expect(createShape('database', { x: 0, y: 0 }, { x: 90, y: 90 }, style)).toMatchObject({ font: 'georgia', fontSize: 28 });
    expect(createText('note', { x: 0, y: 0 }, style)).toMatchObject({ font: 'georgia', fontSize: 28 });
  });

  it('adds no font to lines and freehand strokes, which the API would refuse', () => {
    expect(createLine('arrow', { x: 0, y: 0 }, { x: 9, y: 9 }, DEFAULT_STYLE)).not.toHaveProperty('font');
    expect(createPencil([[0, 0, 0.5]], DEFAULT_STYLE)).not.toHaveProperty('fontSize');
    expect(restyleElement(line('a'), { font: 'arial', fontSize: 40, stroke: 'red' })).toEqual({ ...line('a'), stroke: 'red' });
  });

  it('gives a text the size of its new font size', () => {
    expect(restyleElement(text('a'), { fontSize: 40 })).toMatchObject({ fontSize: 40, height: 50 });
  });

  it('makes a shape taller when its label no longer fits', () => {
    const labelled = shape('a', { label: 'Order service' });
    expect(restyleElement(labelled, { fontSize: 48 }).height).toBeGreaterThan(labelled.height);
    expect(restyleElement(labelled, { fontSize: 12 }).height).toBe(labelled.height);
  });
});

describe('parseDrawingElements', () => {
  it('reads every element of the example shared with the API', () => {
    expect(parseDrawingElements(JSON.stringify(exampleElements))).toEqual(exampleElements);
  });

  it('drops malformed elements and tolerates invalid JSON', () => {
    const invalid = [{ ...shape('a'), stroke: '#ff0000' }, { ...shape('b'), x: null }, { ...shape('c'), font: 'url(x)' }, { type: 'script' }, null];
    expect(parseDrawingElements(JSON.stringify([...invalid, shape('ok')]))).toEqual([shape('ok')]);
    expect(parseDrawingElements('{oops')).toEqual([]);
    expect(parseDrawingElements(null)).toEqual([]);
  });
});
