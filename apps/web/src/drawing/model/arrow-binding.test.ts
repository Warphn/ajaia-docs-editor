import { describe, expect, it } from 'vitest';
import { BINDING_GAP, bindingTargetsOf, outlinePointTowards, updateAttachedLines } from './arrow-binding';
import { line, shape } from './test-elements';
import type { LineElement } from './types';

const left = shape('left', { width: 100, height: 100 });
const right = shape('right', { x: 300, width: 100, height: 100 });
const connector = line('arrow', { startId: 'left', endId: 'right' });

const endpoints = (element: LineElement) => element.points.map(([x, y]) => [element.x + x, element.y + y]);

describe('updateAttachedLines', () => {
  it('connects the facing sides of both shapes, leaving a gap', () => {
    const attached = updateAttachedLines([left, right, connector])[2] as LineElement;
    expect(endpoints(attached)).toEqual([[100 + BINDING_GAP, 50], [300 - BINDING_GAP, 50]]);
  });

  it('follows a shape that moved', () => {
    const attached = updateAttachedLines([left, { ...right, x: 0, y: 300 }, connector])[2] as LineElement;
    expect(endpoints(attached)).toEqual([[50, 100 + BINDING_GAP], [50, 300 - BINDING_GAP]]);
  });

  it('frees the end whose shape is gone and keeps the line where it was', () => {
    const attached = updateAttachedLines([left, right, connector]);
    const remaining = updateAttachedLines([attached[0]!, attached[2]!]);
    expect(remaining[1]).toMatchObject({ startId: 'left', endId: null });
    expect(endpoints(remaining[1] as LineElement)[1]).toEqual([300 - BINDING_GAP, 50]);
  });

  it('returns the same list when nothing changed', () => {
    const settled = updateAttachedLines([left, right, connector]);
    expect(updateAttachedLines(settled)).toBe(settled);
  });
});

describe('outlinePointTowards', () => {
  it('stops at the curved outline of an ellipse and at the edge of a diamond', () => {
    const target = { x: 1000, y: 1050 };
    const ellipse = outlinePointTowards(shape('round', { type: 'ellipse', width: 100, height: 100 }), { x: 1050, y: 1050 });
    expect(Math.hypot(ellipse.x - 50, ellipse.y - 50)).toBeCloseTo(50 + BINDING_GAP);
    const diamond = outlinePointTowards(shape('diamond', { type: 'diamond', width: 100, height: 100 }), { ...target, x: 1050 });
    expect(Math.hypot(diamond.x - 50, diamond.y - 50)).toBeCloseTo(50 / Math.SQRT2 + BINDING_GAP);
  });
});

describe('bindingTargetsOf', () => {
  const frame = shape('frame', { x: -50, y: -50, width: 600, height: 300 });

  it('attaches to shapes but never to other lines', () => {
    const ends = bindingTargetsOf([left, connector], { start: { x: 50, y: 50 }, end: { x: 200, y: 50 } }, 4);
    expect(ends).toEqual({ startId: 'left', endId: null });
  });

  it('leaves a line drawn inside a shape alone', () => {
    const ends = bindingTargetsOf([frame], { start: { x: 0, y: 0 }, end: { x: 200, y: 0 } }, 4);
    expect(ends).toEqual({ startId: null, endId: null });
  });

  it('connects shapes inside a frame, even when the frame is on top of them', () => {
    const ends = bindingTargetsOf([left, right, frame], { start: { x: 50, y: 50 }, end: { x: 350, y: 50 } }, 4);
    expect(ends).toEqual({ startId: 'left', endId: 'right' });
  });
});
