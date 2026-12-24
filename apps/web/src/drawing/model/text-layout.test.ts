import { describe, expect, it } from 'vitest';
import { FIGURES } from './figures';
import { shape, text } from './test-elements';
import { labelArea, layoutLabel, placeText } from './text-layout';
import { FIGURE_TYPES } from './types';

describe('labels', () => {
  it('are centered in a rectangle', () => {
    expect(placeText(shape('box', { label: 'Hi', width: 200 }))).toMatchObject({ lines: ['Hi'], anchor: 'middle', x: 100 });
  });

  it('stay out of the lid of a database', () => {
    const area = labelArea(shape('orders', { type: 'database', width: 130, height: 120 }));
    expect(area.y).toBeGreaterThan(0.13 * 2 * 120 - 1);
  });

  it.each(FIGURE_TYPES)('have room for a word in the figure %s', (type) => {
    const figure = shape('figure', { type, ...FIGURES[type].size, label: 'Orders', fontSize: 20 });
    const { lines, requiredHeight } = layoutLabel(figure);
    expect(lines).toEqual(['Orders']);
    expect(requiredHeight).toBeLessThanOrEqual(figure.height);
  });
});

it('puts the first line where each font has its baseline', () => {
  const handwritten = placeText(text('note', { fontSize: 100 })).firstBaseline;
  expect(handwritten).toBe(88);
  expect(placeText(text('note', { fontSize: 100, font: 'arial' })).firstBaseline).toBe(97);
});
