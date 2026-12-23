import { expect, it } from 'vitest';
import { updateAttachedLines } from './arrow-binding';
import { hasFollowingLines, moveElements } from './move';
import { line, shape } from './test-elements';

const scene = updateAttachedLines([
  shape('a'),
  shape('b', { x: 300 }),
  line('arrow', { startId: 'a', endId: 'b' }),
  shape('unrelated', { y: 500 }),
]);

it('reshapes the attached line and leaves unrelated elements untouched', () => {
  const moved = moveElements(scene, new Set(['b']), 0, 200);
  expect(moved[1]).toMatchObject({ x: 300, y: 200 });
  expect(moved[2]).toMatchObject({ startId: 'a', endId: 'b' });
  expect(moved[2]).not.toBe(scene[2]);
  expect(moved[3]).toBe(scene[3]);
});

it('detaches a line dragged on its own', () => {
  const moved = moveElements(scene, new Set(['arrow']), 0, 50);
  expect(moved[2]).toMatchObject({ y: scene[2]!.y + 50, startId: null, endId: null });
});

it('keeps the line attached when its shapes move along', () => {
  const moved = moveElements(scene, new Set(['a', 'b', 'arrow']), 10, 20);
  expect(moved[2]).toMatchObject({ x: scene[2]!.x + 10, y: scene[2]!.y + 20, startId: 'a', endId: 'b' });
});

it('tells whether lines that stay in place must follow', () => {
  expect(hasFollowingLines(scene, new Set(['b']))).toBe(true);
  expect(hasFollowingLines(scene, new Set(['a', 'b', 'arrow']))).toBe(false);
  expect(hasFollowingLines(scene, new Set(['unrelated']))).toBe(false);
});
