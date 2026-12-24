import {
  ArrowUpRight,
  Circle,
  Diamond,
  Eraser,
  Hand,
  Minus,
  MousePointer2,
  Pencil,
  Square,
  Type,
  type LucideIcon,
} from 'lucide-react';
import { Divider, ToolbarButton } from '../components/ToolbarButton';
import { ToolbarSelect } from '../components/ToolbarSelect';
import { whenDrawingFontIsReady } from './drawing-font';
import {
  DRAWING_TOOLS,
  TOOL_SHORTCUTS,
  useDrawingToolsState,
  type BasicDrawingTool,
  type DrawingTool,
  type DrawingTools,
} from './drawing-tools';
import { FigureLibrary, type LibraryDirection } from './FigureLibrary';
import { FONTS } from './model/fonts';
import { COLOR_LABELS, themeColor } from './model/palette';
import { DRAWING_COLORS, DRAWING_FONTS, isShapeType, type DrawingFont, type DrawingStyle, type PaintColor } from './model/types';

const TOOL_BUTTONS: Record<BasicDrawingTool, { icon: LucideIcon; label: string }> = {
  select: { icon: MousePointer2, label: 'Select' },
  hand: { icon: Hand, label: 'Move around' },
  rectangle: { icon: Square, label: 'Rectangle' },
  diamond: { icon: Diamond, label: 'Diamond' },
  ellipse: { icon: Circle, label: 'Ellipse' },
  arrow: { icon: ArrowUpRight, label: 'Arrow' },
  line: { icon: Minus, label: 'Line' },
  pencil: { icon: Pencil, label: 'Draw freehand' },
  text: { icon: Type, label: 'Text' },
  eraser: { icon: Eraser, label: 'Eraser' },
};
const TOOLS_WITHOUT_STYLE: ReadonlySet<DrawingTool> = new Set(['select', 'hand', 'eraser']);
const FONT_SIZES = [12, 14, 16, 18, 20, 24, 28, 36, 48, 64];
const STROKE_WIDTHS = [
  { width: 1, label: 'Thin' },
  { width: 2, label: 'Medium' },
  { width: 4, label: 'Thick' },
];

/** Drawing tools, next to the text formatting. */
export function DrawingToolButtons({ tools, offers = () => true, libraryOpens = 'down' }: {
  tools: DrawingTools;
  /** Surfaces that cannot use every tool leave some out. */
  offers?: (tool: BasicDrawingTool) => boolean;
  libraryOpens?: LibraryDirection;
}) {
  const { tool: activeTool } = useDrawingToolsState(tools);
  return (
    <div role="group" aria-label="Drawing tools" className={`flex items-center gap-0.5 ${libraryOpens === 'right' ? 'flex-col' : ''}`}>
      {DRAWING_TOOLS.filter(offers).map((tool) => (
        <ToolbarButton
          key={tool}
          icon={TOOL_BUTTONS[tool].icon}
          label={`${TOOL_BUTTONS[tool].label} (${TOOL_SHORTCUTS[tool]})`}
          isActive={tool === activeTool}
          onClick={() => tools.selectTool(tool)}
        />
      ))}
      <FigureLibrary tools={tools} opens={libraryOpens} />
    </div>
  );
}

/** The same tools beside the page, on screens with room for it. */
export function DrawingPalette({ tools }: { tools: DrawingTools }) {
  return (
    <div className="floating-panel print-hidden absolute left-4 top-1/2 z-5 -translate-y-1/2 p-1">
      <DrawingToolButtons tools={tools} libraryOpens="right" />
    </div>
  );
}

export interface ActiveDrawingStyle {
  style: DrawingStyle;
  /** Whether to offer the font: a line or a freehand stroke has none. */
  holdsText: boolean;
}

/** Style to show in the toolbar, or null while the user is writing. */
export function useActiveDrawingStyle(tools: DrawingTools): ActiveDrawingStyle | null {
  const { tool, style, selectionStyle, doesSelectionHoldText } = useDrawingToolsState(tools);
  if (selectionStyle) {
    return { style: selectionStyle, holdsText: doesSelectionHoldText };
  }
  return TOOLS_WITHOUT_STYLE.has(tool) ? null : { style, holdsText: tool === 'text' || isShapeType(tool) };
}

function ColorButton({ color, role, isActive, onClick }: {
  color: PaintColor;
  role: 'stroke' | 'fill';
  isActive: boolean;
  onClick: () => void;
}) {
  const name = color === 'none' ? 'No' : COLOR_LABELS[color];
  const label = `${name} ${role === 'stroke' ? 'line' : 'background'}`;
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={isActive}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={
        'inline-flex h-7 w-7 items-center justify-center rounded-md border-2 ' +
        (isActive ? 'border-primary' : 'border-transparent hover:border-line')
      }
    >
      <span
        aria-hidden="true"
        className={'h-4.5 w-4.5 rounded-sm border border-line-strong ' + (color === 'none' ? 'drawing-no-fill' : '')}
        style={color === 'none' ? undefined : { background: themeColor(color, role) }}
      />
    </button>
  );
}

/** Font and size of texts and labels. */
function TextStyleControls({ tools, style }: { tools: DrawingTools; style: DrawingStyle }) {
  // A text resized with the mouse can have any size.
  const sizes = [...new Set([...FONT_SIZES, style.fontSize])].sort((first, second) => first - second);

  async function applyFont(font: DrawingFont) {
    // Measuring with a font that has not arrived would store the wrong size.
    await whenDrawingFontIsReady(font);
    tools.applyStyle({ font });
  }

  return (
    <>
      <ToolbarSelect
        label="Drawing font"
        value={style.font}
        onChange={(font) => void applyFont(font as DrawingFont)}
        className="w-32"
        style={{ fontFamily: FONTS[style.font].family }}
      >
        {DRAWING_FONTS.map((font) => (
          <option key={font} value={font} style={{ fontFamily: FONTS[font].family }}>
            {FONTS[font].label}
          </option>
        ))}
      </ToolbarSelect>
      <ToolbarSelect
        label="Drawing font size"
        value={style.fontSize}
        onChange={(fontSize) => tools.applyStyle({ fontSize: Number(fontSize) })}
      >
        {sizes.map((size) => (
          <option key={size} value={size}>
            {Math.round(size)}
          </option>
        ))}
      </ToolbarSelect>
      <Divider />
    </>
  );
}

/** Font, colors and stroke of the next element or of the selection. Takes the place of the text formatting. */
export function DrawingStyleControls({ tools, active }: { tools: DrawingTools; active: ActiveDrawingStyle }) {
  const { style, holdsText } = active;
  return (
    <div role="group" aria-label="Drawing style" className="flex flex-wrap items-center gap-0.5">
      {holdsText && <TextStyleControls tools={tools} style={style} />}
      <span className="px-1 text-xs text-ink-faint">Line</span>
      {DRAWING_COLORS.map((color) => (
        <ColorButton
          key={color}
          color={color}
          role="stroke"
          isActive={style.stroke === color}
          onClick={() => tools.applyStyle({ stroke: color })}
        />
      ))}
      <Divider />
      <span className="px-1 text-xs text-ink-faint">Background</span>
      {(['none', ...DRAWING_COLORS] as const).map((color) => (
        <ColorButton
          key={color}
          color={color}
          role="fill"
          isActive={style.fill === color}
          onClick={() => tools.applyStyle({ fill: color })}
        />
      ))}
      <Divider />
      {STROKE_WIDTHS.map(({ width, label }) => (
        <StrokeButton
          key={width}
          label={`${label} line`}
          isActive={style.strokeWidth === width}
          onClick={() => tools.applyStyle({ strokeWidth: width })}
        >
          <line x1="3" y1="9" x2="15" y2="9" strokeWidth={width} />
        </StrokeButton>
      ))}
      <StrokeButton label="Dashed line" isActive={style.dashed} onClick={() => tools.applyStyle({ dashed: !style.dashed })}>
        <line x1="2" y1="9" x2="16" y2="9" strokeWidth={2} strokeDasharray="3 3" />
      </StrokeButton>
    </div>
  );
}

function StrokeButton({ label, isActive, onClick, children }: {
  label: string;
  isActive: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={isActive}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={
        'inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors ' +
        (isActive ? 'bg-primary-soft text-primary' : 'text-ink-muted hover:bg-canvas hover:text-ink')
      }
    >
      <svg width="18" height="18" stroke="currentColor" strokeLinecap="round" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}
