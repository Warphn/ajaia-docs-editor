import type { Point } from './types';

const ANGLE_STEP = Math.PI / 12;

/** With Shift, shapes are as wide as they are tall. */
export function constrainToSquare(start: Point, end: Point): Point {
  const side = Math.max(Math.abs(end.x - start.x), Math.abs(end.y - start.y));
  return { x: start.x + side * (end.x < start.x ? -1 : 1), y: start.y + side * (end.y < start.y ? -1 : 1) };
}

/** With Shift, lines turn in steps of 15 degrees. */
export function constrainToAngle(start: Point, end: Point): Point {
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  const angle = Math.round(Math.atan2(end.y - start.y, end.x - start.x) / ANGLE_STEP) * ANGLE_STEP;
  return { x: start.x + length * Math.cos(angle), y: start.y + length * Math.sin(angle) };
}
