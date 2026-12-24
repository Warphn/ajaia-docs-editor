import { RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Divider, ToolbarButton } from '../components/ToolbarButton';
import { createDrawingTools, useDrawingToolsState } from '../drawing/drawing-tools';
import { DrawingTextEditor } from '../drawing/DrawingTextEditor';
import { DrawingToolButtons } from '../drawing/DrawingToolbar';
import { centerOf, containsPoint, elementBounds } from '../drawing/model/geometry';
import type { DrawingElement } from '../drawing/model/types';
import { ElementsLayer, InteractionLayer } from '../drawing/SurfaceLayers';
import { useDrawingSurface } from '../drawing/use-drawing-surface';
import { useMediaQuery } from '../hooks/use-media-query';
import { BOARD_SIZE, drawingSpace, SHEET, SHEET_PADDING } from './hero-board';
import { HERO_SKETCH } from './hero-sketch';
import { HeroSheet } from './HeroSheet';
import { useHeroBoard } from './use-hero-board';

/** How long the sketch takes to draw itself (see .is-tracing in landing.css). */
const TRACING_MILLISECONDS = 1700;

/**
 * The opening of the site: a real drawing board, with the same engine as the app. White lines are the
 * plan; what enters the page takes the colors of the document.
 */
export function BlueprintBoard({ children }: { children: ReactNode }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [tools] = useState(createDrawingTools);
  const { tool } = useDrawingToolsState(tools);
  const { board, isUntouched, getElements, commit, drop, undo, redo, startOver } = useHeroBoard();
  const [isOverSheet, setIsOverSheet] = useState(false);
  const prefersStillness = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [isTracing, setIsTracing] = useState(!prefersStillness);

  const toBoardPoint = (clientX: number, clientY: number) => {
    const { left, top } = stageRef.current!.getBoundingClientRect();
    return { x: clientX - left, y: clientY - top };
  };
  const isPointOverSheet = ({ clientX, clientY }: { clientX: number; clientY: number }) =>
    containsPoint(SHEET, toBoardPoint(clientX, clientY));

  const surface = useDrawingSurface({
    tools,
    canEdit: true,
    elements: board.elements,
    getElements,
    commit,
    undo,
    redo,
    toSurfacePoint: toBoardPoint,
    getScale: () => 1,
    onMoveOver: (point) => {
      const isOver = isPointOverSheet(point);
      setIsOverSheet(isOver);
      return isOver;
    },
    onMoveDrop: (point, movedElements) => {
      drop(movedElements, isPointOverSheet(point));
      return true;
    },
    onMoveEnd: () => setIsOverSheet(false),
    isVisibleAt: ({ clientX, clientY }) => stageRef.current?.contains(document.elementFromPoint(clientX, clientY)) ?? false,
    focus: () => stageRef.current?.focus({ preventScroll: true }),
  });

  const surfaceRef = useRef(surface);
  surfaceRef.current = surface;
  useEffect(() => tools.onFigureDragStarted((figure, press) => surfaceRef.current.startFigureDrag(figure, press)), [tools]);

  // The sketch ends up selected: dragging any part of it takes the whole to the page.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIsTracing(false);
      if (getElements() === HERO_SKETCH) {
        surfaceRef.current.selectElements(HERO_SKETCH);
      }
    }, prefersStillness ? 0 : TRACING_MILLISECONDS);
    return () => window.clearTimeout(timer);
  }, [getElements, prefersStillness]);

  function restart() {
    startOver();
    tools.selectTool('select');
    surface.selectElements(HERO_SKETCH);
  }

  const isOnPage = ({ id }: DrawingElement) => board.pageIds.has(id);
  const { interaction, editedText, selectedElements } = surface;
  // What is being handled takes the colors of where it is, not of where it came from.
  const handledElement = interaction.draft ?? editedText?.element ?? (interaction.movingIds ? undefined : selectedElements[0]);
  const isHandledOverSheet = handledElement ? containsPoint(SHEET, centerOf(elementBounds(handledElement))) : false;
  const activePalette = isOverSheet || isHandledOverSheet ? 'always-light' : undefined;

  return (
    <div
      ref={stageRef}
      role="group"
      aria-label="Drawing board"
      tabIndex={0}
      data-tool={tool}
      className="canvas-surface relative mx-auto outline-none"
      style={BOARD_SIZE}
      onPointerDown={(event) => {
        stageRef.current?.focus({ preventScroll: true });
        setIsTracing(false);
        surface.handlePointerDown(event);
      }}
      onPointerMove={(event) => {
        if (tool === 'select' && event.buttons === 0) {
          stageRef.current?.toggleAttribute('data-over-element', surface.isOverElement(event));
        }
      }}
      onMouseDown={(event) => !(event.target instanceof HTMLTextAreaElement) && event.preventDefault()}
      onDoubleClick={surface.handleDoubleClick}
      onKeyDown={(event) => event.target === stageRef.current && surface.handleKeyDown(event)}
    >
      {children}

      <div
        className="always-light hero-sheet"
        data-receiving={isOverSheet || undefined}
        style={{ left: SHEET.x, top: SHEET.y, width: SHEET.width, height: SHEET.height, padding: SHEET_PADDING }}
      >
        <HeroSheet>
          <div className="hero-sheet-slot" style={{ height: drawingSpace(board) }} />
        </HeroSheet>
      </div>

      {board.pageIds.size === 0 && <DragHint />}

      <div className={isTracing ? 'is-tracing' : undefined}>
        <ElementsLayer surface={surface} elements={board.elements} shows={(element) => !isOnPage(element)} />
      </div>
      <div className="always-light">
        <ElementsLayer surface={surface} elements={board.elements} shows={isOnPage} />
      </div>
      <div className={activePalette}>
        <InteractionLayer surface={surface} elements={board.elements} scale={1} />
        {editedText && (
          <DrawingTextEditor key={editedText.element.id} element={editedText.element} onFinish={surface.finishTextEditing} />
        )}
      </div>

      <div
        className="always-light absolute bottom-6 left-0 z-10 flex items-center rounded-lg bg-sheet p-1 shadow-[0_8px_24px_rgba(10,20,70,0.35)]"
        onPointerDown={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
      >
        <DrawingToolButtons tools={tools} offers={(offeredTool) => offeredTool !== 'hand'} libraryOpensUp />
        <Divider />
        <ToolbarButton icon={RotateCcw} label="Start over" onClick={restart} disabled={isUntouched} />
      </div>
    </div>
  );
}

function DragHint() {
  return (
    <svg className="hero-hint" width="250" height="80" viewBox="0 0 250 80" aria-hidden="true">
      <text x="0" y="66">Drag it onto the page</text>
      <path d="M 212 62 C 226 56, 236 42, 238 18 M 229 28 L 238 17 L 246 29" />
    </svg>
  );
}
