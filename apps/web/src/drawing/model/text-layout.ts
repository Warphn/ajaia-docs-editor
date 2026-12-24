import { LABEL_INSETS } from './figures';
import { baselineRatioOf, fontFamilyOf, LINE_HEIGHT_RATIO } from './fonts';
import { roundCoordinate } from './geometry';
import type { Bounds, ShapeElement, TextElement, TextFormat } from './types';

/** Limit of the API schema (drawing.schemas.ts): a longer text would make every save fail. */
export const MAX_TEXT_LENGTH = 10_000;
export const DEFAULT_FONT_SIZE = 20;
const LABEL_PADDING = 10;
/** Average glyph width, used where there is no canvas to measure with (tests). */
const FALLBACK_GLYPH_RATIO = 0.55;

let measuringContext: CanvasRenderingContext2D | null | undefined;

function getMeasuringContext(): CanvasRenderingContext2D | null {
  if (measuringContext === undefined) {
    // jsdom has the element but not the drawing API, and logs an error when asked for it.
    const hasCanvas = typeof CanvasRenderingContext2D !== 'undefined';
    measuringContext = hasCanvas ? document.createElement('canvas').getContext('2d') : null;
  }
  return measuringContext;
}

export function measureTextWidth(text: string, format: TextFormat): number {
  const context = getMeasuringContext();
  if (!context) {
    return text.length * format.fontSize * FALLBACK_GLYPH_RATIO;
  }
  context.font = `${format.fontSize}px ${fontFamilyOf(format)}`;
  return context.measureText(text).width;
}

/** Size of a free text, which only breaks where the author pressed Enter. */
export function measureTextBlock(text: string, format: TextFormat): { width: number; height: number } {
  const lines = text.split('\n');
  return {
    width: roundCoordinate(Math.max(1, ...lines.map((line) => measureTextWidth(line, format)))),
    height: roundCoordinate(lines.length * format.fontSize * LINE_HEIGHT_RATIO),
  };
}

function breakLongWord(word: string, maxWidth: number, format: TextFormat): string[] {
  const pieces: string[] = [];
  let piece = '';
  for (const character of word) {
    if (piece && measureTextWidth(piece + character, format) > maxWidth) {
      pieces.push(piece);
      piece = character;
    } else {
      piece += character;
    }
  }
  return [...pieces, piece];
}

/** Breaks text between words to fit `maxWidth`; words longer than a whole line are split. */
export function wrapText(text: string, maxWidth: number, format: TextFormat): string[] {
  return text.split('\n').flatMap((paragraph) => {
    const lines: string[] = [];
    let currentLine = '';
    for (const word of paragraph.split(' ')) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (measureTextWidth(candidate, format) <= maxWidth) {
        currentLine = candidate;
        continue;
      }
      if (currentLine) {
        lines.push(currentLine);
      }
      const pieces = breakLongWord(word, maxWidth, format);
      lines.push(...pieces.slice(0, -1));
      currentLine = pieces.at(-1) ?? '';
    }
    return [...lines, currentLine];
  });
}

/** Where the label goes, relative to the shape's top-left corner. */
export function labelArea(shape: ShapeElement): Bounds {
  const { top, right, bottom, left } = LABEL_INSETS[shape.type];
  const freeWidth = shape.width * (1 - left - right);
  const width = Math.max(shape.fontSize, freeWidth - 2 * LABEL_PADDING);
  return {
    x: shape.width * left + (freeWidth - width) / 2,
    y: shape.height * top,
    width,
    height: shape.height * (1 - top - bottom),
  };
}

/** Wrapped label plus the shape height it needs. */
export function layoutLabel(shape: ShapeElement): { lines: string[]; requiredHeight: number } {
  const lines = wrapText(shape.label, labelArea(shape).width, shape);
  const textHeight = lines.length * shape.fontSize * LINE_HEIGHT_RATIO;
  const { top, bottom } = LABEL_INSETS[shape.type];
  return { lines, requiredHeight: (textHeight + 2 * LABEL_PADDING) / (1 - top - bottom) };
}

/** Text of an element ready to draw: lines, alignment and first baseline, relative to its top-left corner. */
export interface PlacedText {
  lines: string[];
  anchor: 'start' | 'middle';
  x: number;
  firstBaseline: number;
  lineHeight: number;
}

export function placeText(element: ShapeElement | TextElement): PlacedText {
  const lineHeight = element.fontSize * LINE_HEIGHT_RATIO;
  const baseline = element.fontSize * baselineRatioOf(element);
  if (element.type === 'text') {
    return {
      lines: element.text.split('\n'),
      anchor: 'start',
      x: 0,
      firstBaseline: baseline,
      lineHeight,
    };
  }
  const { lines } = layoutLabel(element);
  const area = labelArea(element);
  const top = area.y + (area.height - lines.length * lineHeight) / 2;
  return { lines, anchor: 'middle', x: area.x + area.width / 2, firstBaseline: top + baseline, lineHeight };
}
