import { expect, it } from 'vitest';
import { constrainToAngle, constrainToSquare } from './constrain';

it('makes a square towards the pointer', () => {
  expect(constrainToSquare({ x: 10, y: 10 }, { x: -30, y: 20 })).toEqual({ x: -30, y: 50 });
});

it('snaps a nearly horizontal line without changing its length', () => {
  const end = constrainToAngle({ x: 0, y: 0 }, { x: 100, y: 5 });
  expect(end.y).toBeCloseTo(0);
  expect(end.x).toBeCloseTo(Math.hypot(100, 5));
});
