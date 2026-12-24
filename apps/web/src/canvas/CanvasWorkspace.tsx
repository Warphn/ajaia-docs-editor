import type { Editor } from '@tiptap/react';
import { GripHorizontal, Lock } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { DrawingTools } from '../drawing/drawing-tools';
import { useDrawingToolsState } from '../drawing/drawing-tools';
import { DrawingPalette } from '../drawing/DrawingToolbar';
import { DrawingTextEditor } from '../drawing/DrawingTextEditor';
import { ElementView } from '../drawing/ElementView';
import { centerOf, combinedBounds } from '../drawing/model/geometry';
import { translateElements } from '../drawing/model/transform';
import type { DrawingElement, Point } from '../drawing/model/types';
import { isDragBeyondThreshold, trackPointer } from '../drawing/pointer-gesture';
import { ElementsLayer, InteractionLayer } from '../drawing/SurfaceLayers';
import { useDrawingSurface } from '../drawing/use-drawing-surface';
import { findDrawing } from '../editor/drawing/document-drawings';
import { DrawingBlocksContext, type DrawingBlocks } from '../editor/drawing/drawing-blocks-context';
import { clientToDrawing, drawingFrameIn, type DrawingFrame } from '../editor/drawing/drawing-frame';
import { createDrawingTransfer } from '../editor/drawing/drawing-transfer';
import { findDropPlace, type DropIndicator } from '../editor/drawing/drop-place';
import type { LiveSession } from '../live/live-session';
import { useUndoHistory } from '../live/use-undo-history';
import { CanvasControls } from './CanvasControls';
import { movePage, PAGE_ORIGIN, PAGE_WIDTH, viewportCenteredOnPage } from './page-geometry';
import { usePageLock } from './use-page-lock';
import { usePagePosition } from './use-page-position';
import { usePinchZoom } from './use-pinch-zoom';
import { useViewport } from './use-viewport';

/** Space kept between the text cursor and the edges of the workspace. */
const CARET_MARGIN = 96;

export interface CanvasWorkspaceProps {
  session: LiveSession;
  canEdit: boolean;
  editor: Editor;
  tools: DrawingTools;
  /** The document sheet (editor), placed on the canvas at the page position. */
  page: ReactNode;
  /** Lets the editor pan the canvas so the text cursor stays visible while typing. */
  revealScreenRectRef: React.RefObject<((rect: { top: number; bottom: number }) => void) | null>;
  /** Whether there is room for the drawing tools beside the page. */
  hasPalette: boolean;
}

interface BlockDrag {
  drawingId: string;
  elements: readonly DrawingElement[];
  /** Canvas position of the drawing's own (0, 0). */
  origin: Point;
}

const isInsidePage = (target: EventTarget) => target instanceof Element && target.closest('.canvas-page') !== null;

/**
 * Infinite canvas with the document page on it. Drawings and page share one coordinate system and one
 * moving layer: drawings live around the page, and become blocks of the document when dropped on it.
 */
export function CanvasWorkspace(props: CanvasWorkspaceProps) {
  const { session, canEdit, editor, tools, page, revealScreenRectRef, hasPalette } = props;
  const { canvasStore: store, undoManager } = session;
  const transfer = useMemo(() => createDrawingTransfer(editor, store, undoManager), [editor, store, undoManager]);
  const history = useUndoHistory(undoManager);
  const elements = useSyncExternalStore(store.subscribe, store.getElements);
  const { tool } = useDrawingToolsState(tools);
  const { workspaceRef, worldRef, viewportRef, zoom, ...viewport } = useViewport();
  const { setViewport, toCanvasPoint, toClientPoint, panBy } = viewport;
  const pageRef = useRef<HTMLDivElement>(null);

  const keepPageInPlace = useCallback(
    (movedBy: Point) => panBy(-movedBy.x * viewportRef.current.zoom, -movedBy.y * viewportRef.current.zoom),
    [panBy, viewportRef],
  );
  const { pagePosition, previewPagePosition, savePagePosition } = usePagePosition(session.pageDetails, keepPageInPlace);
  const { isLocked, toggleLock } = usePageLock(session.documentId);
  const [editingDrawingId, setEditingDrawingId] = useState<string | null>(null);
  const [placedElementId, setPlacedElementId] = useState<string | null>(null);
  const [blockDrag, setBlockDrag] = useState<BlockDrag | null>(null);
  const [dropIndicator, setDropIndicator] = useState<DropIndicator | null>(null);
  const [isSpacePressed, setIsSpacePressed] = useState(false);

  // Undo, or someone else, can remove the drawing being edited.
  useEffect(() => {
    if (editingDrawingId === null) {
      return;
    }
    const stopEditingRemovedDrawing = () => {
      if (!findDrawing(editor.state.doc, editingDrawingId)) {
        setEditingDrawingId(null);
      }
    };
    editor.on('transaction', stopEditingRemovedDrawing);
    return () => void editor.off('transaction', stopEditingRemovedDrawing);
  }, [editor, editingDrawingId]);

  const isOverPage = useCallback((clientX: number, clientY: number) => {
    const bounds = pageRef.current?.getBoundingClientRect();
    return (
      !!bounds &&
      clientX >= bounds.left &&
      clientX <= bounds.right &&
      clientY >= bounds.top &&
      clientY <= bounds.bottom
    );
  }, []);

  /** Coordinates the elements will have in the document, so they stay where they are on screen. */
  function toDrawingCoordinates(canvasElements: readonly DrawingElement[], frame: DrawingFrame | null) {
    const bounds = combinedBounds(canvasElements);
    if (!frame || !bounds) {
      return canvasElements;
    }
    const { clientX, clientY } = toClientPoint(bounds);
    const target = clientToDrawing(clientX, clientY, frame);
    return translateElements(canvasElements, target.x - bounds.x, target.y - bounds.y);
  }

  /** A shape drawn over the page belongs to the document: to the drawing being edited, if there is one. */
  function placeNewElement(element: DrawingElement, shouldSelect: boolean): boolean {
    const center = toClientPoint(centerOf(element));
    if (!isOverPage(center.clientX, center.clientY)) {
      return false;
    }
    const editedBlock = pageRef.current?.querySelector(`[data-drawing-block="${editingDrawingId}"]`) ?? null;
    const editedFrame = drawingFrameIn(editedBlock);
    const drop = findDropPlace(editor, center.clientY, { canJoinDrawings: true });
    const place =
      editingDrawingId && editedFrame
        ? { ...drop.place, drawingId: editingDrawingId, isExistingDrawing: true }
        : drop.place;
    transfer.addToDocument(toDrawingCoordinates([element], editedFrame ?? drop.frame), place);
    setEditingDrawingId(place.drawingId);
    setPlacedElementId(shouldSelect ? element.id : null);
    // An editor that just opened takes the focus by itself; one that was open lost it when the press started.
    pageRef.current?.querySelector<HTMLElement>('[data-drawing-editing]')?.focus({ preventScroll: true });
    return true;
  }

  function moveSelectionToDocument(clientY: number, movedElements: readonly DrawingElement[]) {
    const { place, frame } = findDropPlace(editor, clientY, { canJoinDrawings: true });
    transfer.moveToDocument(toDrawingCoordinates(movedElements, frame), place);
  }

  const surface = useDrawingSurface({
    tools,
    canEdit,
    elements,
    getElements: store.getElements,
    commit: store.commit,
    undo: history.undo,
    redo: history.redo,
    toSurfacePoint: toCanvasPoint,
    getScale: () => viewportRef.current.zoom,
    placeNewElement,
    onMoveOver: ({ clientX, clientY }) => {
      const isOverDocument = isOverPage(clientX, clientY);
      setDropIndicator(isOverDocument ? findDropPlace(editor, clientY, { canJoinDrawings: true }).indicator : null);
      return isOverDocument;
    },
    onMoveDrop: ({ clientX, clientY }, movedElements) => {
      if (!isOverPage(clientX, clientY)) {
        return false;
      }
      moveSelectionToDocument(clientY, movedElements);
      return true;
    },
    onMoveEnd: () => setDropIndicator(null),
    isVisibleAt: ({ clientX, clientY }) =>
      workspaceRef.current?.contains(document.elementFromPoint(clientX, clientY)) ?? false,
    focus: () => workspaceRef.current?.focus({ preventScroll: true }),
  });

  const startFigureDragRef = useRef(surface.startFigureDrag);
  startFigureDragRef.current = surface.startFigureDrag;
  useEffect(
    () => tools.onFigureDragStarted((figure, press) => startFigureDragRef.current(figure, press)),
    [tools],
  );

  function startBlockDrag(event: React.PointerEvent, drawingId: string, onClick: () => void) {
    const frame = drawingFrameIn(event.currentTarget);
    const drawing = findDrawing(editor.state.doc, drawingId);
    if (!frame || !drawing) {
      return;
    }
    const grabbedPoint = clientToDrawing(event.clientX, event.clientY, frame);
    const pressedAt = { clientX: event.clientX, clientY: event.clientY };
    const originAt = (pointerEvent: PointerEvent): Point => {
      const point = toCanvasPoint(pointerEvent.clientX, pointerEvent.clientY);
      return { x: point.x - grabbedPoint.x, y: point.y - grabbedPoint.y };
    };
    const endDrag = () => {
      setBlockDrag(null);
      setDropIndicator(null);
    };
    let isDragging = false;
    trackPointer(event.pointerId, {
      onMove: (moveEvent) => {
        isDragging ||= isDragBeyondThreshold(pressedAt, moveEvent);
        if (!isDragging) {
          return;
        }
        const { clientX, clientY } = moveEvent;
        setBlockDrag({ drawingId, elements: drawing.elements, origin: originAt(moveEvent) });
        setDropIndicator(
          isOverPage(clientX, clientY) ? findDropPlace(editor, clientY, { canJoinDrawings: false }).indicator : null,
        );
      },
      onEnd: (endEvent) => {
        endDrag();
        if (!isDragging) {
          onClick();
        } else if (isOverPage(endEvent.clientX, endEvent.clientY)) {
          const { place } = findDropPlace(editor, endEvent.clientY, { canJoinDrawings: false });
          transfer.moveInDocument(drawingId, place.blockIndex);
        } else {
          const canvasElements = transfer.moveToCanvas(drawingId, originAt(endEvent));
          workspaceRef.current?.focus({ preventScroll: true });
          surface.selectElements(canvasElements);
        }
      },
      onCancel: endDrag,
    });
  }
  const startBlockDragRef = useRef(startBlockDrag);
  startBlockDragRef.current = startBlockDrag;

  const editDrawing = useCallback(
    (drawingId: string | null) => {
      tools.selectTool('select');
      setEditingDrawingId(drawingId);
      setPlacedElementId(null);
    },
    [tools],
  );
  const draggedDrawingId = blockDrag?.drawingId ?? null;
  const drawingBlocks = useMemo<DrawingBlocks>(
    () => ({
      tools,
      zoom,
      editingDrawingId,
      placedElementId,
      draggedDrawingId,
      editDrawing,
      startBlockDrag: (...dragArguments) => startBlockDragRef.current(...dragArguments),
    }),
    [tools, zoom, editingDrawingId, placedElementId, draggedDrawingId, editDrawing],
  );

  const centerOnPage = useCallback(
    (position: Point) => setViewport(viewportCenteredOnPage(position, workspaceRef.current?.clientWidth ?? 1200)),
    [setViewport, workspaceRef],
  );
  // Start with the page centered, whatever position it was saved at.
  useLayoutEffect(() => centerOnPage(session.pageDetails.getPagePosition()), [centerOnPage, session]);

  // Registered by hand because React's wheel listeners are passive and could not stop the browser's own scroll.
  const { navigateWithWheel } = viewport;
  useEffect(() => {
    const workspace = workspaceRef.current;
    workspace?.addEventListener('wheel', navigateWithWheel, { passive: false });
    return () => workspace?.removeEventListener('wheel', navigateWithWheel);
  }, [navigateWithWheel, workspaceRef]);

  // Picking a tool in the toolbar moves the keyboard to the canvas, so Esc and the shortcuts work.
  useEffect(() => {
    if (tool !== 'select' && !workspaceRef.current?.contains(document.activeElement?.closest('[data-drawing-editing]') ?? null)) {
      workspaceRef.current?.focus({ preventScroll: true });
    }
  }, [tool, workspaceRef]);

  // Replaces the browser's own scrolling, which would shift the whole workspace instead.
  useLayoutEffect(() => {
    revealScreenRectRef.current = (rect) => {
      const bounds = workspaceRef.current?.getBoundingClientRect();
      if (!bounds) {
        return;
      }
      if (rect.bottom > bounds.bottom - CARET_MARGIN) {
        panBy(0, bounds.bottom - CARET_MARGIN - rect.bottom);
      } else if (rect.top < bounds.top + CARET_MARGIN) {
        panBy(0, bounds.top + CARET_MARGIN - rect.top);
      }
    };
    return () => {
      revealScreenRectRef.current = null;
    };
  }, [panBy, revealScreenRectRef, workspaceRef]);

  function startPanning(event: React.PointerEvent) {
    event.preventDefault();
    let previous = { x: event.clientX, y: event.clientY };
    workspaceRef.current?.setAttribute('data-panning', '');
    const stopPanning = () => workspaceRef.current?.removeAttribute('data-panning');
    trackPointer(event.pointerId, {
      onMove: (moveEvent) => {
        panBy(moveEvent.clientX - previous.x, moveEvent.clientY - previous.y);
        previous = { x: moveEvent.clientX, y: moveEvent.clientY };
      },
      onEnd: stopPanning,
      onCancel: stopPanning,
    });
  }

  const trackFingers = usePinchZoom(viewport.pinch);
  const isPanningTool = tool === 'hand' || isSpacePressed;
  // Drawing over the page must not place the text cursor or select text.
  const isPageInert = isPanningTool || tool !== 'select';

  function handlePointerDown(event: React.PointerEvent) {
    const isOnPage = isInsidePage(event.target);
    if (tool === 'select' && editingDrawingId !== null) {
      setEditingDrawingId(null);
    }
    if (event.button === 1) {
      startPanning(event);
      return;
    }
    if (isOnPage) {
      surface.clearSelection();
      return;
    }
    workspaceRef.current?.focus({ preventScroll: true });
    if (event.button === 0 && (isPanningTool || !canEdit)) {
      startPanning(event);
      return;
    }
    surface.handlePointerDown(event);
  }

  function showHoverCursor(event: React.PointerEvent) {
    if (tool === 'select' && canEdit && event.buttons === 0 && workspaceRef.current) {
      const isOverElement = !isInsidePage(event.target) && surface.isOverElement(event);
      workspaceRef.current.toggleAttribute('data-over-element', isOverElement);
    }
  }

  function handleKeyDown(event: React.KeyboardEvent) {
    // Keys pressed in the page belong to the text editor.
    if (event.target !== workspaceRef.current) {
      return;
    }
    if (event.key === ' ') {
      event.preventDefault();
      setIsSpacePressed(true);
      return;
    }
    surface.handleKeyDown(event);
  }

  function startPageDrag(event: React.PointerEvent) {
    if (isLocked || event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const pressedAt = { x: event.clientX, y: event.clientY };
    const positionAtStart = pagePosition;
    let position = positionAtStart;
    trackPointer(event.pointerId, {
      onMove: (moveEvent) => {
        const distance = { x: moveEvent.clientX - pressedAt.x, y: moveEvent.clientY - pressedAt.y };
        position = movePage(positionAtStart, distance, viewportRef.current.zoom);
        previewPagePosition(position);
      },
      onEnd: () => savePagePosition(position),
      onCancel: () => previewPagePosition(null),
    });
  }

  /** Editors move the page back to its original spot; viewers just recenter on the saved layout. */
  function resetPagePosition() {
    const hasMoved = pagePosition.x !== PAGE_ORIGIN.x || pagePosition.y !== PAGE_ORIGIN.y;
    if (canEdit && hasMoved) {
      savePagePosition(PAGE_ORIGIN);
    }
    centerOnPage(session.pageDetails.getPagePosition());
  }

  return (
    <div className="canvas-workspace relative isolate flex flex-1 overflow-clip">
      <div
        ref={workspaceRef}
        role="group"
        aria-label="Canvas"
        tabIndex={0}
        data-tool={isSpacePressed ? 'hand' : tool}
        className="canvas-surface canvas-grid relative flex-1 overflow-clip outline-none"
        onPointerDownCapture={trackFingers}
        onPointerDown={handlePointerDown}
        onPointerMove={showHoverCursor}
        // Keeps the browser from selecting the page's text while dragging on the canvas.
        onMouseDown={(event) =>
          !isInsidePage(event.target) && !(event.target instanceof HTMLTextAreaElement) && event.preventDefault()
        }
        onDoubleClick={(event) => !isInsidePage(event.target) && surface.handleDoubleClick(event)}
        onKeyDown={handleKeyDown}
        onKeyUp={(event) => event.key === ' ' && setIsSpacePressed(false)}
        onBlur={() => setIsSpacePressed(false)}
      >
        <div ref={worldRef} className="canvas-world">
          <ElementsLayer surface={surface} elements={elements} />
          <div
            ref={pageRef}
            data-inert={isPageInert || undefined}
            className="canvas-page absolute left-0 top-0"
            style={{ width: PAGE_WIDTH, transform: `translate(${pagePosition.x}px, ${pagePosition.y}px)` }}
          >
            {canEdit && (
              <button
                type="button"
                onPointerDown={startPageDrag}
                disabled={isLocked}
                title={isLocked ? 'Page position is locked' : 'Drag to move the page on the canvas'}
                className={
                  'print-hidden mb-1 flex h-6 w-full items-center justify-center gap-1.5 rounded-t-md text-xs text-ink-muted ' +
                  (isLocked ? 'cursor-not-allowed' : 'cursor-grab hover:bg-sheet/70 hover:text-ink active:cursor-grabbing')
                }
              >
                {isLocked ? <Lock size={12} aria-hidden="true" /> : <GripHorizontal size={16} aria-hidden="true" />}
                <span className={isLocked ? undefined : 'sr-only'}>{isLocked ? 'Page locked' : 'Drag to move page'}</span>
              </button>
            )}
            <DrawingBlocksContext.Provider value={drawingBlocks}>{page}</DrawingBlocksContext.Provider>
          </div>
          {blockDrag && (
            <svg
              className="drawing-layer drawing-drag-layer"
              aria-hidden="true"
              style={{ transform: `translate(${blockDrag.origin.x}px, ${blockDrag.origin.y}px)` }}
            >
              {blockDrag.elements.map((element) => (
                <ElementView key={element.id} element={element} />
              ))}
            </svg>
          )}
          <InteractionLayer surface={surface} elements={elements} scale={zoom} />
          {surface.editedText && (
            <DrawingTextEditor
              key={surface.editedText.element.id}
              element={surface.editedText.element}
              onFinish={surface.finishTextEditing}
            />
          )}
        </div>
        {dropIndicator && <DropIndicatorView indicator={dropIndicator} workspace={workspaceRef.current} />}
      </div>

      {canEdit && hasPalette && <DrawingPalette tools={tools} />}
      <CanvasControls
        zoom={zoom}
        isLocked={isLocked}
        canEdit={canEdit}
        onZoom={viewport.zoomTo}
        onToggleLock={toggleLock}
        onResetPosition={resetPagePosition}
      />
    </div>
  );
}

function DropIndicatorView({ indicator, workspace }: { indicator: DropIndicator; workspace: HTMLElement | null }) {
  const bounds = workspace?.getBoundingClientRect();
  const position = { left: indicator.left - (bounds?.left ?? 0), top: indicator.top - (bounds?.top ?? 0) };
  return indicator.height === 0 ? (
    <div className="drop-line" style={{ ...position, width: indicator.width }} />
  ) : (
    <div className="drop-outline" style={{ ...position, width: indicator.width, height: indicator.height }} />
  );
}
