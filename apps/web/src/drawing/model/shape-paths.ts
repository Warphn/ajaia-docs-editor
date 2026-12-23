import { getStroke } from 'perfect-freehand';
import rough from 'roughjs';
import type { Options } from 'roughjs/bin/core';
import { isLine, type DrawingElement, type LineElement, type LinePoint, type PencilElement } from './types';

/** One SVG path, relative to the element's top-left corner. */
export interface ShapePath {
  d: string;
  /** Which of the element's colors paints it, and how. */
  paint: 'stroke' | 'fill' | 'solid-stroke';
}

const generator = rough.generator();
const CORNER_RADIUS = 14;
const ARROWHEAD_LENGTH = 16;
const ARROWHEAD_ANGLE = Math.PI / 7;
const PENCIL_SIZE_RATIO = 3.2;
/** Pressure reported by mice and by pens that cannot measure it. */
const NEUTRAL_PRESSURE = 0.5;

function roughOptions(element: DrawingElement): Options {
  return {
    // rough.js treats seed 0 as "random on every call".
    seed: element.seed || 1,
    strokeWidth: element.strokeWidth,
    roughness: 1,
    // Drawing dashes twice would fill the gaps of the first pass.
    disableMultiStroke: element.dashed,
    preserveVertices: isLine(element),
    fixedDecimalPlaceDigits: 1,
  };
}

function roundedRectanglePath(width: number, height: number): string {
  const radius = Math.min(CORNER_RADIUS, width / 4, height / 4);
  return (
    `M ${radius} 0 L ${width - radius} 0 Q ${width} 0 ${width} ${radius} ` +
    `L ${width} ${height - radius} Q ${width} ${height} ${width - radius} ${height} ` +
    `L ${radius} ${height} Q 0 ${height} 0 ${height - radius} L 0 ${radius} Q 0 0 ${radius} 0 Z`
  );
}

function diamondPath(width: number, height: number): string {
  return `M ${width / 2} 0 L ${width} ${height / 2} L ${width / 2} ${height} L 0 ${height / 2} Z`;
}

function ellipsePath(width: number, height: number): string {
  const radii = `${width / 2} ${height / 2}`;
  return `M 0 ${height / 2} A ${radii} 0 1 1 ${width} ${height / 2} A ${radii} 0 1 1 0 ${height / 2} Z`;
}

function outlinePath(element: DrawingElement): string {
  if (element.type === 'diamond') {
    return diamondPath(element.width, element.height);
  }
  if (element.type === 'ellipse') {
    return ellipsePath(element.width, element.height);
  }
  return roundedRectanglePath(element.width, element.height);
}

function shapeOutline(element: DrawingElement): ShapePath[] {
  const options = roughOptions(element);
  const { width, height } = element;
  const drawable =
    element.type === 'ellipse'
      ? generator.ellipse(width / 2, height / 2, width, height, options)
      : generator.path(outlinePath(element), options);
  const strokes = generator.toPaths(drawable).map((path): ShapePath => ({ d: path.d, paint: 'stroke' }));
  return element.fill === 'none' ? strokes : [{ d: outlinePath(element), paint: 'fill' }, ...strokes];
}

function arrowheadWings(points: readonly LinePoint[]): [LinePoint, LinePoint, LinePoint] | null {
  const tip = points.at(-1)!;
  const previous = points.findLast(([x, y]) => x !== tip[0] || y !== tip[1]);
  if (!previous) {
    return null;
  }
  const direction = Math.atan2(tip[1] - previous[1], tip[0] - previous[0]);
  const lastSegmentLength = Math.hypot(tip[0] - previous[0], tip[1] - previous[1]);
  const length = Math.min(ARROWHEAD_LENGTH, lastSegmentLength / 2);
  const wing = (angle: number): LinePoint => [
    tip[0] - length * Math.cos(direction + angle),
    tip[1] - length * Math.sin(direction + angle),
  ];
  return [wing(ARROWHEAD_ANGLE), tip, wing(-ARROWHEAD_ANGLE)];
}

function linePaths(element: LineElement): ShapePath[] {
  const options = roughOptions(element);
  const points = element.points.map(([x, y]): [number, number] => [x, y]);
  const drawables = [points.length > 2 ? generator.curve(points, options) : generator.linearPath(points, options)];
  const wings = element.type === 'arrow' ? arrowheadWings(element.points) : null;
  if (wings) {
    drawables.push(generator.linearPath(wings.map(([x, y]): [number, number] => [x, y]), options));
  }
  return drawables.flatMap((drawable) =>
    generator.toPaths(drawable).map((path): ShapePath => ({ d: path.d, paint: 'stroke' })),
  );
}

/** Smooth closed path through the outline polygon computed by perfect-freehand. */
function smoothClosedPath(outline: readonly number[][]): string {
  if (outline.length === 0) {
    return '';
  }
  const format = (value: number) => value.toFixed(1);
  const segments = outline.map(([x = 0, y = 0], pointIndex) => {
    const [nextX = 0, nextY = 0] = outline[(pointIndex + 1) % outline.length]!;
    return `${format(x)} ${format(y)} ${format((x + nextX) / 2)} ${format((y + nextY) / 2)}`;
  });
  const [startX = 0, startY = 0] = outline[0]!;
  return `M ${format(startX)} ${format(startY)} Q ${segments.join(' ')} Z`;
}

function pencilPaths(element: PencilElement): ShapePath[] {
  const outline = getStroke(
    element.points.map((point) => [...point]),
    {
      size: element.strokeWidth * PENCIL_SIZE_RATIO,
      thinning: 0.55,
      smoothing: 0.5,
      streamline: 0.35,
      simulatePressure: element.points.every(([, , pressure]) => pressure === NEUTRAL_PRESSURE),
      last: true,
    },
  );
  return [{ d: smoothClosedPath(outline), paint: 'solid-stroke' }];
}

/**
 * Everything to draw for an element except its text, as plain data. The screen and the file exporter
 * both use it, so an exported drawing looks exactly like the one on the page.
 */
export function shapePaths(element: DrawingElement): ShapePath[] {
  if (element.type === 'text' || element.type === 'image') {
    return [];
  }
  if (element.type === 'pencil') {
    return pencilPaths(element);
  }
  return isLine(element) ? linePaths(element) : shapeOutline(element);
}

/** Dash pattern matching the stroke width, or undefined for a continuous line. */
export function dashPattern(element: DrawingElement): string | undefined {
  return element.dashed ? `${element.strokeWidth * 4} ${element.strokeWidth * 4}` : undefined;
}

const MAX_CACHED_SHAPES = 3_000;
const cacheByGeometry = new Map<string, ShapePath[]>();
const cacheByPoints = new WeakMap<object, Map<string, ShapePath[]>>();

function remember(cache: Map<string, ShapePath[]>, key: string, element: DrawingElement): ShapePath[] {
  const cachedPaths = cache.get(key);
  if (cachedPaths) {
    return cachedPaths;
  }
  if (cache.size >= MAX_CACHED_SHAPES) {
    cache.clear();
  }
  const paths = shapePaths(element);
  cache.set(key, paths);
  return paths;
}

/**
 * `shapePaths` remembered by what affects the drawing. Position does not, so dropping hundreds of
 * moved elements costs no path computation.
 */
export function cachedShapePaths(element: DrawingElement): ShapePath[] {
  const look = `${element.type}|${element.seed}|${element.strokeWidth}|${element.dashed}|${element.fill !== 'none'}`;
  if (isLine(element) || element.type === 'pencil') {
    const cache = cacheByPoints.get(element.points) ?? new Map<string, ShapePath[]>();
    cacheByPoints.set(element.points, cache);
    return remember(cache, look, element);
  }
  return remember(cacheByGeometry, `${look}|${element.width}|${element.height}`, element);
}
