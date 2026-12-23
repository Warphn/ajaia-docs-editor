import type { DrawingColor, PaintColor } from './types';

export const COLOR_LABELS: Record<DrawingColor, string> = {
  ink: 'Black',
  red: 'Red',
  orange: 'Orange',
  yellow: 'Yellow',
  green: 'Green',
  blue: 'Blue',
};

/** Light values, for files that leave the app. Keep in sync with the variables in styles.css. */
const EXPORT_COLORS: Record<'stroke' | 'fill', Record<DrawingColor, string>> = {
  stroke: { ink: '#1b2230', red: '#c92a2a', orange: '#d9480f', yellow: '#a87400', green: '#2b8a3e', blue: '#1864ab' },
  fill: { ink: '#dfe3ea', red: '#ffc9c9', orange: '#ffd8a8', yellow: '#ffec99', green: '#b2f2bb', blue: '#a5d8ff' },
};

export type ColorResolver = (color: PaintColor, role: 'stroke' | 'fill') => string;

/** On screen, colors are CSS variables that change with the theme and go back to light when printing. */
export const themeColor: ColorResolver = (color, role) => (color === 'none' ? 'none' : `var(--drawing-${role}-${color})`);

export const exportColor: ColorResolver = (color, role) => (color === 'none' ? 'none' : EXPORT_COLORS[role][color]);
