import { useMemo } from 'react';
import { ElementView } from './ElementView';
import type { AlignmentGuide } from './model/align';
import { combinedBounds, elementBounds } from './model/geometry';
import { ALL_HANDLES, CORNER_HANDLES, keepsProportions, type ResizeHandle } from './model/transform';
import { isLine, type Bounds, type DrawingElement, type LineElement } from './model/types';
import type { DrawingSurface, LineEnd } from './use-drawing-surface';

/** Screen pixels, whatever the zoom. */
const HANDLE_SIZE = 9;
const HANDLE_TOUCH_SIZE = 20;
const SELECTION_MARGIN = 5;
/** How far a guide goes past the elements it connects. */
const GUIDE_OVERHANG = 10;

const HANDLE_CURSORS: Record<ResizeHandle, string> = {
  nw: 'nwse-resize',
  se: 'nwse-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
};

/** The elements at rest. Those being dragged move to the top layer for the duration of the gesture. */
export function ElementsLayer({ surface, elements, shows = () => true }: {
  surface: DrawingSurface;
  elements: readonly DrawingElement[];
  /** Which elements this layer has, for surfaces that split them in several. */
  shows?: (element: DrawingElement) => boolean;
}) {
  const { interaction, editedText } = surface;
  const visibleElements = (interaction.preview ?? elements).filter(shows);
  return (
    <svg className="drawing-layer" aria-hidden="true">
      {visibleElements.map(
        (element) =>
          !interaction.movingIds?.has(element.id) && (
            <ElementView
              key={element.id}
              element={element}
              isFaded={interaction.erasingIds?.has(element.id) ?? false}
              isTextHidden={editedText?.element.id === element.id}
            />
          ),
      )}
    </svg>
  );
}

function Handle({ x, y, scale, cursor, label, onPointerDown }: {
  x: number;
  y: number;
  scale: number;
  cursor: string;
  label: string;
  onPointerDown: (event: React.PointerEvent) => void;
}) {
  const size = HANDLE_SIZE / scale;
  const touchSize = HANDLE_TOUCH_SIZE / scale;
  return (
    <g
      data-handle={label}
      style={{ cursor, pointerEvents: 'all' }}
      onPointerDown={(event) => {
        // Handles sit above the canvas and the page; neither should start its own gesture.
        event.stopPropagation();
        event.preventDefault();
        onPointerDown(event);
      }}
    >
      <rect x={x - touchSize / 2} y={y - touchSize / 2} width={touchSize} height={touchSize} fill="transparent" />
      <rect
        x={x - size / 2}
        y={y - size / 2}
        width={size}
        height={size}
        rx={2 / scale}
        className="drawing-handle"
        strokeWidth={1.5 / scale}
      />
    </g>
  );
}

function BoxOutline({ bounds, scale, margin = 0, isDashed = false }: {
  bounds: Bounds;
  scale: number;
  margin?: number;
  isDashed?: boolean;
}) {
  const space = margin / scale;
  return (
    <rect
      x={bounds.x - space}
      y={bounds.y - space}
      width={bounds.width + 2 * space}
      height={bounds.height + 2 * space}
      className="drawing-outline"
      strokeWidth={1.5 / scale}
      strokeDasharray={isDashed ? `${4 / scale} ${4 / scale}` : undefined}
    />
  );
}

function GuideLine({ guide, scale }: { guide: AlignmentGuide; scale: number }) {
  const { axis, position } = guide;
  const start = guide.start - GUIDE_OVERHANG / scale;
  const end = guide.end + GUIDE_OVERHANG / scale;
  const line = axis === 'x' ? { x1: position, x2: position, y1: start, y2: end } : { x1: start, x2: end, y1: position, y2: position };
  return <line {...line} data-alignment-guide={axis} className="drawing-guide" strokeWidth={1.25 / scale} />;
}

function LineEndHandles({ line, scale, surface }: { line: LineElement; scale: number; surface: DrawingSurface }) {
  const lineEnds: [LineEnd, readonly [number, number]][] = [
    ['start', line.points[0]!],
    ['end', line.points.at(-1)!],
  ];
  return lineEnds.map(([lineEnd, [x, y]]) => (
    <Handle
      key={lineEnd}
      x={line.x + x}
      y={line.y + y}
      scale={scale}
      cursor="crosshair"
      label={lineEnd}
      onPointerDown={(event) => surface.startLineEndMove(event, line, lineEnd)}
    />
  ));
}

function ResizeHandles({ elements, bounds, scale, surface }: {
  elements: readonly DrawingElement[];
  bounds: Bounds;
  scale: number;
  surface: DrawingSurface;
}) {
  const handles = keepsProportions(elements) ? CORNER_HANDLES : ALL_HANDLES;
  const space = SELECTION_MARGIN / scale;
  return handles.map((handle) => {
    const x = handle.includes('w') ? bounds.x - space : handle.includes('e') ? bounds.x + bounds.width + space : bounds.x + bounds.width / 2;
    const y = handle.includes('n') ? bounds.y - space : handle.includes('s') ? bounds.y + bounds.height + space : bounds.y + bounds.height / 2;
    return (
      <Handle
        key={handle}
        x={x}
        y={y}
        scale={scale}
        cursor={HANDLE_CURSORS[handle]}
        label={handle}
        onPointerDown={(event) => surface.startResize(event, handle)}
      />
    );
  });
}

function SelectionView({ surface, elements, scale }: {
  surface: DrawingSurface;
  elements: readonly DrawingElement[];
  scale: number;
}) {
  const selectedIds = new Set(surface.selectedElements.map(({ id }) => id));
  const selection = elements.filter(({ id }) => selectedIds.has(id));
  const bounds = combinedBounds(selection);
  if (!bounds || surface.editedText) {
    return null;
  }
  const [firstElement] = selection;
  if (selection.length === 1 && firstElement && isLine(firstElement)) {
    return <LineEndHandles line={firstElement} scale={scale} surface={surface} />;
  }
  return (
    <>
      <BoxOutline bounds={bounds} scale={scale} margin={SELECTION_MARGIN} />
      <ResizeHandles elements={selection} bounds={bounds} scale={scale} surface={surface} />
    </>
  );
}

/** What is drawn above everything, the page included: dragged elements, the draft and the selection. */
export function InteractionLayer({ surface, elements, scale }: {
  surface: DrawingSurface;
  elements: readonly DrawingElement[];
  scale: number;
}) {
  const { interaction, dragLayerRef } = surface;
  const { movingIds, draft, marquee, bindingTargetId, guides } = interaction;
  const visibleElements = interaction.preview ?? elements;
  // From the untouched elements: the layer itself carries the movement.
  const movingElements = useMemo(
    () => (movingIds ? elements.filter(({ id }) => movingIds.has(id)) : []),
    [elements, movingIds],
  );
  const bindingTarget = bindingTargetId ? elements.find(({ id }) => id === bindingTargetId) : undefined;
  return (
    <>
      {movingIds && (
        <svg ref={dragLayerRef} className="drawing-layer drawing-drag-layer" aria-hidden="true">
          {movingElements.map((element) => (
            <ElementView key={element.id} element={element} />
          ))}
        </svg>
      )}
      <svg className="drawing-layer" aria-hidden="true">
        {draft && <ElementView element={draft} />}
        {bindingTarget && <BoxOutline bounds={elementBounds(bindingTarget)} scale={scale} margin={4} isDashed />}
        {marquee && (
          <rect
            x={marquee.x}
            y={marquee.y}
            width={marquee.width}
            height={marquee.height}
            className="drawing-marquee"
            strokeWidth={1 / scale}
          />
        )}
        {guides.map((guide) => (
          <GuideLine key={`${guide.axis}${guide.position}`} guide={guide} scale={scale} />
        ))}
        {!movingIds && <SelectionView surface={surface} elements={visibleElements} scale={scale} />}
      </svg>
    </>
  );
}
