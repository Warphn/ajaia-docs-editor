import type { DrawingFont, TextFormat } from './types';

export const LINE_HEIGHT_RATIO = 1.25;

interface FontDefinition {
  label: string;
  family: string;
  /**
   * Distance from the top of a line to its baseline, for a font size of 1: the font's ascent centered in
   * the line height. Keeps a text in place when its text box opens and closes.
   */
  baselineRatio: number;
}

/** The handwriting drawings had from the start, and the fonts of the document text (editor/font-options.ts). */
export const FONTS: Record<DrawingFont, FontDefinition> = {
  hand: { label: 'Handwritten', family: 'Excalifont, "Comic Sans MS", cursive', baselineRatio: 0.88 },
  plex: { label: 'IBM Plex Sans', family: '"IBM Plex Sans", ui-sans-serif, system-ui, sans-serif', baselineRatio: 1 },
  arial: { label: 'Arial', family: 'Arial, Helvetica, sans-serif', baselineRatio: 0.97 },
  times: { label: 'Times New Roman', family: '"Times New Roman", Times, serif', baselineRatio: 0.96 },
  georgia: { label: 'Georgia', family: 'Georgia, serif', baselineRatio: 0.97 },
  roboto: { label: 'Roboto', family: 'Roboto, sans-serif', baselineRatio: 0.97 },
  courier: { label: 'Courier New', family: '"Courier New", Courier, monospace', baselineRatio: 0.89 },
};

export const fontOf = ({ font }: Pick<TextFormat, 'font'>): DrawingFont => font ?? 'hand';
export const fontFamilyOf = (format: Pick<TextFormat, 'font'>): string => FONTS[fontOf(format)].family;
export const baselineRatioOf = (format: Pick<TextFormat, 'font'>): number => FONTS[fontOf(format)].baselineRatio;
