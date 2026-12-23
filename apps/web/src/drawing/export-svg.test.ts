import { describe, expect, it } from 'vitest';
import exampleElements from '../../../../fixtures/drawing-elements.json';
import { drawingToSvg } from './export-svg';
import { shape, text } from './model/test-elements';
import type { DrawingElement } from './model/types';

const parse = (svg: string) => new DOMParser().parseFromString(svg, 'image/svg+xml');

describe('drawingToSvg', () => {
  it('writes every kind of element as valid XML, with fixed light colors', () => {
    const svg = drawingToSvg(exampleElements as unknown as DrawingElement[], null);
    const parsed = parse(svg);
    expect(parsed.querySelector('parsererror')).toBeNull();
    expect(parsed.querySelectorAll('svg > g')).toHaveLength(exampleElements.length);
    expect(svg).not.toContain('var(--');
  });

  it('escapes what the author typed', () => {
    const parsed = parse(drawingToSvg([text('note', { text: '<script>alert("1")</script> & co' })], null));
    expect(parsed.querySelector('script')).toBeNull();
    expect(parsed.querySelector('tspan')?.textContent).toBe('<script>alert("1")</script> & co');
  });

  it('frames the drawing with some space around it', () => {
    const parsed = parse(drawingToSvg([shape('box', { x: 100, y: 50 })], null));
    expect(parsed.documentElement.getAttribute('viewBox')).toBe('84 34 132 92');
  });
});
