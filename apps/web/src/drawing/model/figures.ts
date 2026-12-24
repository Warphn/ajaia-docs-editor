import type { Bounds, FigureType, ShapeType } from './types';

/** Parts of the shape's width and height that a label must leave free. */
interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

interface Figure {
  label: string;
  /** Size when placed with a click or from the library. */
  size: { width: number; height: number };
  labelInsets: Insets;
  /** Silhouette, painted with the background color. */
  outline: (width: number, height: number) => string;
  /** Strokes inside or attached to the silhouette. */
  details?: (width: number, height: number) => string[];
}

const CORNER_RADIUS = 14;

export function roundedBoxPath({ x, y, width, height }: Bounds, cornerRadius = CORNER_RADIUS): string {
  const radius = Math.min(cornerRadius, width / 4, height / 4);
  const right = x + width;
  const bottom = y + height;
  return (
    `M ${x + radius} ${y} L ${right - radius} ${y} Q ${right} ${y} ${right} ${y + radius} ` +
    `L ${right} ${bottom - radius} Q ${right} ${bottom} ${right - radius} ${bottom} ` +
    `L ${x + radius} ${bottom} Q ${x} ${bottom} ${x} ${bottom - radius} L ${x} ${y + radius} Q ${x} ${y} ${x + radius} ${y} Z`
  );
}

export function ellipsePath({ x, y, width, height }: Bounds): string {
  const radii = `${width / 2} ${height / 2}`;
  const middle = y + height / 2;
  return `M ${x} ${middle} A ${radii} 0 1 1 ${x + width} ${middle} A ${radii} 0 1 1 ${x} ${middle} Z`;
}

function circlePath(centerX: number, centerY: number, radius: number): string {
  return ellipsePath({ x: centerX - radius, y: centerY - radius, width: 2 * radius, height: 2 * radius });
}

function insets(sides: Partial<Insets> = {}): Insets {
  return { top: 0, right: 0, bottom: 0, left: 0, ...sides };
}

/** Standard pictures of software diagrams. Each one is a single element: it moves, resizes and holds arrows as a whole. */
export const FIGURES: Record<FigureType, Figure> = {
  person: {
    label: 'Person',
    size: { width: 110, height: 130 },
    labelInsets: insets({ top: 0.37 }),
    outline: (width, height) =>
      `${ellipsePath({ x: width * 0.3, y: 0, width: width * 0.4, height: height * 0.34 })} ` +
      roundedBoxPath({ x: 0, y: height * 0.37, width, height: height * 0.63 }, 28),
  },
  browser: {
    label: 'Web page',
    size: { width: 190, height: 130 },
    labelInsets: insets({ top: 0.2 }),
    outline: (width, height) => roundedBoxPath({ x: 0, y: 0, width, height }),
    details: (width, height) => {
      const radius = Math.min(width, height) * 0.03;
      const dots = [1, 2, 3].map((dotNumber) => circlePath(dotNumber * radius * 3.6, height * 0.1, radius));
      return [`M 0 ${height * 0.2} L ${width} ${height * 0.2}`, ...dots];
    },
  },
  phone: {
    label: 'Mobile app',
    size: { width: 100, height: 170 },
    labelInsets: insets({ top: 0.1, bottom: 0.1 }),
    outline: (width, height) => roundedBoxPath({ x: 0, y: 0, width, height }),
    details: (width, height) => [
      `M ${width * 0.38} ${height * 0.06} L ${width * 0.62} ${height * 0.06}`,
      `M 0 ${height * 0.12} L ${width} ${height * 0.12}`,
      `M 0 ${height * 0.88} L ${width} ${height * 0.88}`,
    ],
  },
  terminal: {
    label: 'Terminal',
    size: { width: 180, height: 120 },
    labelInsets: insets({ top: 0.28 }),
    outline: (width, height) => roundedBoxPath({ x: 0, y: 0, width, height }),
    details: (width, height) => {
      const unit = Math.min(width, height) * 0.09;
      return [
        `M ${unit * 1.5} ${unit * 1.4} L ${unit * 2.5} ${unit * 2.2} L ${unit * 1.5} ${unit * 3}`,
        `M ${unit * 3.1} ${unit * 3} L ${unit * 4.6} ${unit * 3}`,
      ];
    },
  },
  server: {
    label: 'Server',
    size: { width: 150, height: 130 },
    labelInsets: insets({ top: 0.22, bottom: 0.22 }),
    outline: (width, height) => roundedBoxPath({ x: 0, y: 0, width, height }),
    details: (width, height) => {
      const radius = Math.min(width, height) * 0.03;
      return [0.11, 0.89].flatMap((rowMiddle) => [
        circlePath(width * 0.12, height * rowMiddle, radius),
        `M ${width * 0.55} ${height * rowMiddle} L ${width * 0.88} ${height * rowMiddle}`,
        `M 0 ${height * (rowMiddle < 0.5 ? 0.22 : 0.78)} L ${width} ${height * (rowMiddle < 0.5 ? 0.22 : 0.78)}`,
      ]);
    },
  },
  service: {
    label: 'Service',
    size: { width: 170, height: 100 },
    labelInsets: insets({ left: 0.1, right: 0.1 }),
    outline: (width, height) =>
      `M ${width * 0.16} 0 L ${width * 0.84} 0 L ${width} ${height / 2} L ${width * 0.84} ${height} ` +
      `L ${width * 0.16} ${height} L 0 ${height / 2} Z`,
  },
  component: {
    label: 'Component',
    size: { width: 170, height: 100 },
    labelInsets: insets({ left: 0.16 }),
    outline: (width, height) => {
      const left = width * 0.08;
      return (
        `M ${left} 0 L ${width} 0 L ${width} ${height} L ${left} ${height} L ${left} ${height * 0.8} ` +
        `L 0 ${height * 0.8} L 0 ${height * 0.6} L ${left} ${height * 0.6} L ${left} ${height * 0.4} ` +
        `L 0 ${height * 0.4} L 0 ${height * 0.2} L ${left} ${height * 0.2} Z`
      );
    },
    details: (width, height) =>
      [0.2, 0.6].map(
        (tabTop) =>
          `M ${width * 0.08} ${height * tabTop} L ${width * 0.16} ${height * tabTop} ` +
          `L ${width * 0.16} ${height * (tabTop + 0.2)} L ${width * 0.08} ${height * (tabTop + 0.2)}`,
      ),
  },
  container: {
    label: 'Container',
    size: { width: 170, height: 110 },
    labelInsets: insets({ top: 0.16, right: 0.1 }),
    outline: (width, height) =>
      `M 0 ${height * 0.16} L ${width * 0.1} 0 L ${width} 0 L ${width} ${height * 0.84} ` +
      `L ${width * 0.9} ${height} L 0 ${height} Z`,
    details: (width, height) => [
      `M 0 ${height * 0.16} L ${width * 0.9} ${height * 0.16} L ${width * 0.9} ${height}`,
      `M ${width * 0.9} ${height * 0.16} L ${width} 0`,
    ],
  },
  database: {
    label: 'Database',
    size: { width: 130, height: 120 },
    labelInsets: insets({ top: 0.26, bottom: 0.04 }),
    outline: (width, height) => {
      const radii = `${width / 2} ${height * 0.13}`;
      return (
        `M 0 ${height * 0.13} A ${radii} 0 0 1 ${width} ${height * 0.13} ` +
        `L ${width} ${height * 0.87} A ${radii} 0 0 1 0 ${height * 0.87} Z`
      );
    },
    details: (width, height) => [
      `M 0 ${height * 0.13} A ${width / 2} ${height * 0.13} 0 0 0 ${width} ${height * 0.13}`,
    ],
  },
  queue: {
    label: 'Queue',
    size: { width: 190, height: 90 },
    labelInsets: insets({ left: 0.05, right: 0.16 }),
    outline: (width, height) => {
      const radii = `${width * 0.08} ${height / 2}`;
      return (
        `M ${width * 0.08} 0 L ${width * 0.92} 0 A ${radii} 0 0 1 ${width * 0.92} ${height} ` +
        `L ${width * 0.08} ${height} A ${radii} 0 0 1 ${width * 0.08} 0 Z`
      );
    },
    details: (width, height) => [
      `M ${width * 0.92} 0 A ${width * 0.08} ${height / 2} 0 0 0 ${width * 0.92} ${height}`,
    ],
  },
  bucket: {
    label: 'Storage bucket',
    size: { width: 140, height: 120 },
    labelInsets: insets({ top: 0.24, right: 0.09, bottom: 0.04, left: 0.09 }),
    outline: (width, height) =>
      `M 0 ${height * 0.12} A ${width / 2} ${height * 0.12} 0 0 1 ${width} ${height * 0.12} ` +
      `L ${width * 0.86} ${height * 0.91} A ${width * 0.36} ${height * 0.09} 0 0 1 ${width * 0.14} ${height * 0.91} Z`,
    details: (width, height) => [
      `M 0 ${height * 0.12} A ${width / 2} ${height * 0.12} 0 0 0 ${width} ${height * 0.12}`,
    ],
  },
  cloud: {
    label: 'Cloud',
    size: { width: 190, height: 120 },
    labelInsets: insets({ top: 0.26, right: 0.12, bottom: 0.06, left: 0.12 }),
    outline: (width, height) => {
      const at = (x: number, y: number) => `${x * width} ${y * height}`;
      return (
        `M ${at(0.23, 1)} C ${at(0.09, 1)} ${at(0, 0.87)} ${at(0, 0.71)} C ${at(0, 0.55)} ${at(0.08, 0.43)} ${at(0.19, 0.42)} ` +
        `C ${at(0.2, 0.17)} ${at(0.33, 0)} ${at(0.49, 0)} C ${at(0.63, 0)} ${at(0.74, 0.11)} ${at(0.79, 0.29)} ` +
        `C ${at(0.92, 0.3)} ${at(1, 0.45)} ${at(1, 0.64)} C ${at(1, 0.85)} ${at(0.91, 1)} ${at(0.77, 1)} Z`
      );
    },
  },
  document: {
    label: 'File',
    size: { width: 110, height: 140 },
    labelInsets: insets({ top: 0.18 }),
    outline: (width, height) =>
      `M 0 0 L ${width * 0.76} 0 L ${width} ${height * 0.18} L ${width} ${height} L 0 ${height} Z`,
    details: (width, height) => [
      `M ${width * 0.76} 0 L ${width * 0.76} ${height * 0.18} L ${width} ${height * 0.18}`,
    ],
  },
  folder: {
    label: 'Folder',
    size: { width: 160, height: 110 },
    labelInsets: insets({ top: 0.16 }),
    outline: (width, height) =>
      `M 0 0 L ${width * 0.36} 0 L ${width * 0.45} ${height * 0.16} L ${width} ${height * 0.16} ` +
      `L ${width} ${height} L 0 ${height} Z`,
  },
  message: {
    label: 'Message',
    size: { width: 160, height: 110 },
    labelInsets: insets({ top: 0.42 }),
    outline: (width, height) => `M 0 0 L ${width} 0 L ${width} ${height} L 0 ${height} Z`,
    details: (width, height) => [`M 0 0 L ${width / 2} ${height * 0.42} L ${width} 0`],
  },
  lock: {
    label: 'Security',
    size: { width: 120, height: 130 },
    labelInsets: insets({ top: 0.4 }),
    outline: (width, height) => roundedBoxPath({ x: 0, y: height * 0.4, width, height: height * 0.6 }),
    details: (width, height) => [
      `M ${width * 0.26} ${height * 0.4} L ${width * 0.26} ${height * 0.22} ` +
        `A ${width * 0.24} ${height * 0.22} 0 0 1 ${width * 0.74} ${height * 0.22} L ${width * 0.74} ${height * 0.4}`,
    ],
  },
};

/** Order of the figures in the library. */
export const FIGURE_GROUPS: readonly { label: string; figures: readonly FigureType[] }[] = [
  { label: 'People and apps', figures: ['person', 'browser', 'phone', 'terminal'] },
  { label: 'Services', figures: ['server', 'service', 'component', 'container'] },
  { label: 'Data and cloud', figures: ['database', 'queue', 'bucket', 'cloud'] },
  { label: 'Files and messages', figures: ['document', 'folder', 'message', 'lock'] },
];

/** The largest rectangle that fits inside an ellipse leaves this much on each side. */
const ELLIPSE_INSET = (1 - Math.SQRT1_2) / 2;
const figureInsets = Object.fromEntries(
  Object.entries(FIGURES).map(([type, { labelInsets }]) => [type, labelInsets]),
) as Record<FigureType, Insets>;

export const LABEL_INSETS: Record<ShapeType, Insets> = {
  rectangle: insets(),
  ellipse: { top: ELLIPSE_INSET, right: ELLIPSE_INSET, bottom: ELLIPSE_INSET, left: ELLIPSE_INSET },
  diamond: { top: 0.25, right: 0.25, bottom: 0.25, left: 0.25 },
  ...figureInsets,
};

const BASIC_SHAPE_SIZE = { width: 160, height: 80 };

/** Size of a shape created with a click instead of a drag. */
export function defaultSizeOf(type: ShapeType): { width: number; height: number } {
  return type === 'rectangle' || type === 'diamond' || type === 'ellipse' ? BASIC_SHAPE_SIZE : FIGURES[type].size;
}
