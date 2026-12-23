import type { DrawingColor, PaintColor } from '../model/types';
import { readString } from './legacy-values';

interface ParsedColor {
  red: number;
  green: number;
  blue: number;
  alpha: number;
}

const HEX_COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
/** Below this saturation a color reads as grey, whatever its hue says. */
const GREY_SATURATION = 0.2;
/** Very dark colors with little color in them read as black even when technically saturated. */
const BLACK_LIGHTNESS = 0.2;
const BLACK_CHROMA = 0.1;
/** A grey this light was chosen as white, which in our format means no fill. */
const WHITE_LIGHTNESS = 0.95;

/** Upper hue limit, in degrees, of each palette color going around the color wheel. */
const HUE_LIMITS: readonly (readonly [number, DrawingColor])[] = [
  [15, 'red'],
  [40, 'orange'],
  [70, 'yellow'],
  [175, 'green'],
  [300, 'blue'],
  [360, 'red'],
];

function parseColor(value: string): ParsedColor | null {
  if (value === 'transparent') {
    return { red: 0, green: 0, blue: 0, alpha: 0 };
  }
  const digits = HEX_COLOR.exec(value)?.[1];
  if (!digits) {
    return null;
  }
  const fullDigits = digits.length === 3 ? [...digits].map((digit) => digit + digit).join('') : digits;
  const channel = (position: number) => parseInt(fullDigits.slice(position * 2, position * 2 + 2), 16) / 255;
  return { red: channel(0), green: channel(1), blue: channel(2), alpha: fullDigits.length === 8 ? channel(3) : 1 };
}

function hueOf({ red, green, blue }: ParsedColor, chroma: number): number {
  const strongest = Math.max(red, green, blue);
  let sector: number;
  if (strongest === red) {
    sector = (green - blue) / chroma;
  } else if (strongest === green) {
    sector = (blue - red) / chroma + 2;
  } else {
    sector = (red - green) / chroma + 4;
  }
  return (sector * 60 + 360) % 360;
}

/**
 * Picks the palette color a person would call this one. Distance between RGB values would turn pastel
 * fills into greys, so hue and lightness decide.
 */
function nameColor(color: ParsedColor): { name: DrawingColor; isWhite: boolean } {
  const strongest = Math.max(color.red, color.green, color.blue);
  const weakest = Math.min(color.red, color.green, color.blue);
  const chroma = strongest - weakest;
  const lightness = (strongest + weakest) / 2;
  const saturation = chroma === 0 ? 0 : chroma / (1 - Math.abs(2 * lightness - 1));
  const isGrey = saturation < GREY_SATURATION || (lightness < BLACK_LIGHTNESS && chroma < BLACK_CHROMA);
  if (isGrey) {
    return { name: 'ink', isWhite: lightness >= WHITE_LIGHTNESS };
  }
  const hue = hueOf(color, chroma);
  const name = HUE_LIMITS.find(([limit]) => hue < limit)?.[1] ?? 'red';
  return { name, isWhite: false };
}

export function toStrokeColor(value: unknown): PaintColor {
  const color = parseColor(readString(value));
  if (!color) {
    return 'ink';
  }
  // White strokes become ink: there is no white in the palette and "none" would hide the element.
  return color.alpha === 0 ? 'none' : nameColor(color).name;
}

export function toFillColor(value: unknown): PaintColor {
  const color = parseColor(readString(value));
  if (!color || color.alpha === 0) {
    return 'none';
  }
  const { name, isWhite } = nameColor(color);
  return isWhite ? 'none' : name;
}

/** 0 for no color, 1 for a solid one. */
export function alphaOf(value: unknown): number {
  return parseColor(readString(value))?.alpha ?? 1;
}
