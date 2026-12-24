import { boundsFromPoints, boundsBetween, roundCoordinate } from './geometry';
import { DEFAULT_FONT_SIZE, measureTextBlock } from './text-layout';
import { growToFitLabel, withAbsolutePoints } from './transform';
import {
  isLine,
  isShape,
  type DrawingElement,
  type DrawingStyle,
  type LineElement,
  type PencilElement,
  type PencilPoint,
  type Point,
  type ShapeElement,
  type ShapeType,
  type TextElement,
} from './types';

export const DEFAULT_STYLE: DrawingStyle = {
  stroke: 'ink',
  fill: 'none',
  strokeWidth: 2,
  dashed: false,
  font: 'hand',
  fontSize: DEFAULT_FONT_SIZE,
};
const MAX_SEED = 2 ** 31 - 1;
const PENCIL_SIMPLIFICATION = 0.35;

const createSeed = () => Math.floor(Math.random() * MAX_SEED) + 1;

function createBase({ stroke, fill, strokeWidth, dashed }: DrawingStyle) {
  return { id: crypto.randomUUID(), angle: 0, stroke, fill, strokeWidth, dashed, seed: createSeed() };
}

export function createShape(type: ShapeType, start: Point, end: Point, style: DrawingStyle): ShapeElement {
  const { font, fontSize } = style;
  return { ...createBase(style), type, ...boundsBetween(start, end), label: '', font, fontSize };
}

export function createLine(type: LineElement['type'], start: Point, end: Point, style: DrawingStyle): LineElement {
  const line: LineElement = {
    ...createBase(style),
    type,
    fill: 'none',
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    points: [],
    startId: null,
    endId: null,
  };
  return withAbsolutePoints(line, [start, end]);
}

export function createText(text: string, position: Point, style: DrawingStyle): TextElement {
  const { font, fontSize } = style;
  return {
    ...createBase(style),
    type: 'text',
    fill: 'none',
    dashed: false,
    x: roundCoordinate(position.x),
    y: roundCoordinate(position.y),
    ...measureTextBlock(text, style),
    text,
    font,
    fontSize,
  };
}

/** Keeps the samples that shape the stroke (Ramer–Douglas–Peucker); a pen sends far more than needed. */
export function simplifyStroke(points: readonly PencilPoint[], tolerance = PENCIL_SIMPLIFICATION): PencilPoint[] {
  if (points.length <= 2) {
    return [...points];
  }
  const isKept = new Array<boolean>(points.length).fill(false);
  isKept[0] = true;
  isKept[points.length - 1] = true;
  const pendingRanges: [number, number][] = [[0, points.length - 1]];
  while (pendingRanges.length > 0) {
    const [firstIndex, lastIndex] = pendingRanges.pop()!;
    const [startX, startY] = points[firstIndex]!;
    const [endX, endY] = points[lastIndex]!;
    const length = Math.hypot(endX - startX, endY - startY);
    let farthestIndex = -1;
    let farthestDistance = tolerance;
    for (let pointIndex = firstIndex + 1; pointIndex < lastIndex; pointIndex += 1) {
      const [x, y] = points[pointIndex]!;
      const distance =
        length === 0
          ? Math.hypot(x - startX, y - startY)
          : Math.abs((endX - startX) * (startY - y) - (startX - x) * (endY - startY)) / length;
      if (distance > farthestDistance) {
        farthestDistance = distance;
        farthestIndex = pointIndex;
      }
    }
    if (farthestIndex !== -1) {
      isKept[farthestIndex] = true;
      pendingRanges.push([firstIndex, farthestIndex], [farthestIndex, lastIndex]);
    }
  }
  return points.filter((_, pointIndex) => isKept[pointIndex]);
}

/** Builds a freehand stroke from canvas samples. */
export function createPencil(samples: readonly PencilPoint[], style: DrawingStyle): PencilElement {
  const bounds = boundsFromPoints(samples.map(([x, y]) => ({ x, y })));
  const oneDecimal = (value: number) => Math.round(value * 10) / 10;
  return {
    ...createBase(style),
    type: 'pencil',
    fill: 'none',
    dashed: false,
    x: roundCoordinate(bounds.x),
    y: roundCoordinate(bounds.y),
    width: roundCoordinate(bounds.width),
    height: roundCoordinate(bounds.height),
    points: simplifyStroke(samples).map(
      ([x, y, pressure]) =>
        [oneDecimal(x - bounds.x), oneDecimal(y - bounds.y), Math.round(pressure * 100) / 100] as const,
    ),
  };
}

/** Copies elements under new ids; lines stay attached only to shapes copied along with them. */
export function duplicateElements(elements: readonly DrawingElement[]): DrawingElement[] {
  const newIds = new Map(elements.map((element) => [element.id, crypto.randomUUID() as string]));
  return elements.map((element) => {
    const copy = { ...element, id: newIds.get(element.id)! };
    if (!isLine(copy)) {
      return copy;
    }
    return {
      ...copy,
      startId: copy.startId === null ? null : (newIds.get(copy.startId) ?? null),
      endId: copy.endId === null ? null : (newIds.get(copy.endId) ?? null),
    };
  });
}

/** The change without what has no meaning for this element: lines have no font, texts no background. */
function changeFor(element: DrawingElement, change: Partial<DrawingStyle>): Partial<DrawingStyle> {
  const { fill, font, fontSize, ...lineChange } = change;
  const textChange = { ...(font && { font }), ...(fontSize && { fontSize }) };
  if (isShape(element)) {
    return { ...lineChange, ...textChange, ...(fill && { fill }) };
  }
  return element.type === 'text' ? { ...lineChange, ...textChange } : lineChange;
}

/** Applies a style change to an element. Texts get the size of their new font. */
export function restyleElement(element: DrawingElement, change: Partial<DrawingStyle>): DrawingElement {
  if (element.type === 'image') {
    return element;
  }
  const restyled = { ...element, ...changeFor(element, change) } as DrawingElement;
  if (restyled.type === 'text') {
    return { ...restyled, ...measureTextBlock(restyled.text, restyled) };
  }
  return growToFitLabel(restyled);
}
