import { describe, expect, it } from 'vitest';
import exampleElements from '../../../../../fixtures/drawing-elements.json';
import { createLine, createPencil, createShape, createText, DEFAULT_STYLE, duplicateElements, restyleElements, simplifyStroke } from './create-element';
import { parseDrawingElements } from './parse-elements';
import { shapePaths } from './shape-paths';
import { line, shape, text } from './test-elements';
import type { DrawingElement, LineElement, PencilPoint } from './types';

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
    const restyled = restyleElements([shape('a'), text('b'), line('c')], { fill: 'blue', stroke: 'red' });
    expect(restyled.map(({ fill, stroke }) => [fill, stroke])).toEqual([['blue', 'red'], ['none', 'red'], ['none', 'red']]);
  });

  it('sizes a text by its lines', () => {
    expect(createText('a\nb', { x: 0, y: 0 }, DEFAULT_STYLE, 20).height).toBe(50);
  });
});

describe('parseDrawingElements', () => {
  it('reads every element of the example shared with the API', () => {
    expect(parseDrawingElements(JSON.stringify(exampleElements))).toEqual(exampleElements);
  });

  it('drops malformed elements and tolerates invalid JSON', () => {
    const invalid = [{ ...shape('a'), stroke: '#ff0000' }, { ...shape('b'), x: null }, { type: 'script' }, null];
    expect(parseDrawingElements(JSON.stringify([...invalid, shape('ok')]))).toEqual([shape('ok')]);
    expect(parseDrawingElements('{oops')).toEqual([]);
    expect(parseDrawingElements(null)).toEqual([]);
  });
});
