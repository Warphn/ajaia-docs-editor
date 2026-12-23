import { roundCoordinate } from './geometry';
import type { ShapeElement, TextElement } from './types';

export const DRAWING_FONT_FAMILY = 'Excalifont, "Comic Sans MS", cursive';
export const LINE_HEIGHT_RATIO = 1.25;
/** Distance from the top of a line to its baseline: the font's ascent centered in the line height. */
export const BASELINE_RATIO = 0.88;
/** Limit of the API schema (drawing.schemas.ts): a longer text would make every save fail. */
export const MAX_TEXT_LENGTH = 10_000;
export const DEFAULT_FONT_SIZE = 20;
const LABEL_PADDING = 10;
/** Average glyph width, used where there is no canvas to measure with (tests). */
const FALLBACK_GLYPH_RATIO = 0.55;

/** Share of the box usable by a label: the largest rectangle that fits inside each outline. */
const LABEL_AREA_RATIO: Record<ShapeElement['type'], number> = {
  rectangle: 1,
  ellipse: Math.SQRT1_2,
  diamond: 0.5,
};

let measuringContext: CanvasRenderingContext2D | null | undefined;

function getMeasuringContext(): CanvasRenderingContext2D | null {
  if (measuringContext === undefined) {
    // jsdom has the element but not the drawing API, and logs an error when asked for it.
    const hasCanvas = typeof CanvasRenderingContext2D !== 'undefined';
    measuringContext = hasCanvas ? document.createElement('canvas').getContext('2d') : null;
  }
  return measuringContext;
}

export function measureTextWidth(text: string, fontSize: number): number {
  const context = getMeasuringContext();
  if (!context) {
    return text.length * fontSize * FALLBACK_GLYPH_RATIO;
  }
  context.font = `${fontSize}px ${DRAWING_FONT_FAMILY}`;
  return context.measureText(text).width;
}

/** Size of a free text, which only breaks where the author pressed Enter. */
export function measureTextBlock(text: string, fontSize: number): { width: number; height: number } {
  const lines = text.split('\n');
  return {
    width: roundCoordinate(Math.max(1, ...lines.map((line) => measureTextWidth(line, fontSize)))),
    height: roundCoordinate(lines.length * fontSize * LINE_HEIGHT_RATIO),
  };
}

function breakLongWord(word: string, maxWidth: number, fontSize: number): string[] {
  const pieces: string[] = [];
  let piece = '';
  for (const character of word) {
    if (piece && measureTextWidth(piece + character, fontSize) > maxWidth) {
      pieces.push(piece);
      piece = character;
    } else {
      piece += character;
    }
  }
  return [...pieces, piece];
}

/** Breaks text between words to fit `maxWidth`; words longer than a whole line are split. */
export function wrapText(text: string, maxWidth: number, fontSize: number): string[] {
  return text.split('\n').flatMap((paragraph) => {
    const lines: string[] = [];
    let currentLine = '';
    for (const word of paragraph.split(' ')) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (measureTextWidth(candidate, fontSize) <= maxWidth) {
        currentLine = candidate;
        continue;
      }
      if (currentLine) {
        lines.push(currentLine);
      }
      const pieces = breakLongWord(word, maxWidth, fontSize);
      lines.push(...pieces.slice(0, -1));
      currentLine = pieces.at(-1) ?? '';
    }
    return [...lines, currentLine];
  });
}

export function labelMaxWidth(shape: ShapeElement): number {
  return Math.max(shape.fontSize, shape.width * LABEL_AREA_RATIO[shape.type] - 2 * LABEL_PADDING);
}

/** Wrapped label plus the shape height it needs. */
export function layoutLabel(shape: ShapeElement): { lines: string[]; requiredHeight: number } {
  const lines = wrapText(shape.label, labelMaxWidth(shape), shape.fontSize);
  const textHeight = lines.length * shape.fontSize * LINE_HEIGHT_RATIO;
  return { lines, requiredHeight: (textHeight + 2 * LABEL_PADDING) / LABEL_AREA_RATIO[shape.type] };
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
  if (element.type === 'text') {
    return {
      lines: element.text.split('\n'),
      anchor: 'start',
      x: 0,
      firstBaseline: element.fontSize * BASELINE_RATIO,
      lineHeight,
    };
  }
  const { lines } = layoutLabel(element);
  const top = (element.height - lines.length * lineHeight) / 2;
  return { lines, anchor: 'middle', x: element.width / 2, firstBaseline: top + element.fontSize * BASELINE_RATIO, lineHeight };
}
