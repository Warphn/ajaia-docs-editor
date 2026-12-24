import { describe, expect, it } from 'vitest';
import { alignableBounds, alignmentGuides, alignmentOffset, alignmentTargets } from './align';
import { line, pencil, shape, text } from './test-elements';

const TARGET = { x: 100, y: 100, width: 80, height: 40 };
const SCREEN = { x: 0, y: 0, width: 1000, height: 800 };

describe('alignmentOffset', () => {
  it('brings a side to the closest side of another element', () => {
    expect(alignmentOffset({ x: 104, y: 300, width: 50, height: 50 }, [TARGET], 6)).toEqual({ x: -4, y: 0 });
    expect(alignmentOffset({ x: 177, y: 300, width: 50, height: 50 }, [TARGET], 6)).toEqual({ x: 3, y: 0 });
  });

  it('lines up the middles of elements with different sizes', () => {
    expect(alignmentOffset({ x: 300, y: 112, width: 50, height: 10 }, [TARGET], 6)).toEqual({ x: 0, y: 3 });
  });

  it('leaves elements that are not near anything where they are', () => {
    expect(alignmentOffset({ x: 300, y: 300, width: 50, height: 50 }, [TARGET], 6)).toEqual({ x: 0, y: 0 });
  });

  it('does not align a side with a middle', () => {
    expect(alignmentOffset({ x: 141, y: 300, width: 50, height: 50 }, [TARGET], 6)).toEqual({ x: 0, y: 0 });
  });

  it('aligns only the sides that a resize moves', () => {
    const resized = { x: 103, y: 300, width: 80, height: 50 };
    expect(alignmentOffset(resized, [TARGET], 6, { x: ['end'], y: [] })).toEqual({ x: -3, y: 0 });
    expect(alignmentOffset(resized, [TARGET], 6, { x: [], y: ['end'] })).toEqual({ x: 0, y: 0 });
  });
});

describe('alignmentGuides', () => {
  it('draws one line through every element on the same side', () => {
    const farTarget = { x: 100, y: 500, width: 30, height: 20 };
    const guides = alignmentGuides({ x: 100, y: 300, width: 50, height: 50 }, [TARGET, farTarget]);
    expect(guides).toEqual([{ axis: 'x', position: 100, start: 100, end: 520 }]);
  });

  it('shows both sides and the middle for elements of the same size', () => {
    const guides = alignmentGuides({ ...TARGET, y: 300 }, [TARGET]);
    expect(guides.map(({ position }) => position)).toEqual([100, 140, 180]);
  });

  it('shows nothing when nothing is aligned', () => {
    expect(alignmentGuides({ x: 300, y: 300, width: 50, height: 50 }, [TARGET])).toEqual([]);
  });
});

describe('alignmentTargets', () => {
  it('leaves out what is moving, lines, freehand strokes and what is off screen', () => {
    const elements = [shape('moving'), shape('near'), text('note'), line('arrow'), pencil('scribble'), shape('far', { x: 5000 })];
    expect(alignmentTargets(elements, new Set(['moving']), SCREEN)).toHaveLength(2);
  });
});

it('ignores the arrows moved along with shapes, which have a box of their own', () => {
  expect(alignableBounds([shape('box'), line('arrow', { x: 500 })])).toEqual({ x: 0, y: 0, width: 100, height: 60 });
  expect(alignableBounds([line('arrow')])).toBeNull();
});
