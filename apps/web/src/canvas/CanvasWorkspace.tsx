import type { Editor } from '@tiptap/react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { api } from '../api/client';
import type { StoredCanvasScene } from '../api/types';
import { convertLegacyScene } from '../drawing/legacy/convert-legacy-scene';
import type { DrawingTools } from '../drawing/drawing-tools';
import { useDrawingToolsState } from '../drawing/drawing-tools';
import { DrawingTextEditor } from '../drawing/DrawingTextEditor';
import { ElementView } from '../drawing/ElementView';
import { centerOf, combinedBounds } from '../drawing/model/geometry';
import { elementsToSaveOnCanvas, mustDocumentWaitForCanvas } from '../drawing/model/save-safety';
import { translateElements } from '../drawing/model/transform';
import { SCENE_VERSION, type DrawingElement, type DrawingScene, type Point } from '../drawing/model/types';
import { isDragBeyondThreshold, trackPointer } from '../drawing/pointer-gesture';
import { ElementsLayer, InteractionLayer } from '../drawing/SurfaceLayers';
import { useDrawingSurface } from '../drawing/use-drawing-surface';
import { elementIdsInHtml, findDrawing, moveDrawingBlock } from '../editor/drawing/document-drawings';
import { createDocumentLink } from '../editor/drawing/document-link';
import { DrawingBlocksContext, type DrawingBlocks } from '../editor/drawing/drawing-blocks-context';
import { clientToDrawing, drawingFrameIn, type DrawingFrame } from '../editor/drawing/drawing-frame';
import { findDropPlace, type DropIndicator } from '../editor/drawing/drop-place';
import { createCanvasSaver, type CanvasSaveStatus } from './canvas-saver';
import { CanvasControls } from './CanvasControls';
import { CanvasZoomControls } from './CanvasZoomControls';
import { movePage, PAGE_ORIGIN, PAGE_WIDTH, viewportCenteredOnPage } from './page-geometry';
import { usePageLock } from './use-page-lock';
import { useViewport } from './use-viewport';

/** Space kept between the text cursor and the edges of the workspace. */
const CARET_MARGIN = 96;

/** How the document's autosave cooperates with the canvas, so moved drawings are never lost. */
export interface CanvasSaveGuard {
  /** Resolves once the document may be saved without elements that moved to the canvas. */
  beforeDocumentSave: (contentHtml: string) => Promise<void>;
  afterDocumentSave: (contentHtml: string) => void;
}

export interface CanvasWorkspaceProps {
  documentId: string;
  canEdit: boolean;
  editor: Editor;
  tools: DrawingTools;
  initialScene: StoredCanvasScene | null;
  /** Content of the document when it was opened. */
  initialContentHtml: string;
  /** The document sheet (editor), placed on the canvas at the page position. */
  page: ReactNode;
  saveGuardRef: React.RefObject<CanvasSaveGuard | null>;
  /** Lets the editor pan the canvas so the text cursor stays visible while typing. */
  revealScreenRectRef: React.RefObject<((rect: { top: number; bottom: number }) => void) | null>;
  onSceneSaved: (scene: DrawingScene) => void;
  onPrint: () => void;
  onExportMarkdown: () => void;
}

interface BlockDrag {
  drawingId: string;
  elements: readonly DrawingElement[];
  /** Canvas position of the drawing's own (0, 0). */
  origin: Point;
}

function openScene(scene: StoredCanvasScene | null): DrawingScene {
  if (!scene) {
    return { version: SCENE_VERSION, elements: [], pagePosition: PAGE_ORIGIN };
  }
  return 'version' in scene ? scene : convertLegacyScene(scene);
}

const isInsidePage = (target: EventTarget) => target instanceof Element && target.closest('.canvas-page') !== null;

/**
 * Infinite canvas with the document page on it. Drawings and page share one coordinate system and one
 * moving layer: drawings live around the page, and become blocks of the document when dropped on it.
 */
export function CanvasWorkspace(props: CanvasWorkspaceProps) {
  const { documentId, canEdit, editor, tools, page, saveGuardRef, revealScreenRectRef } = props;
  const [initialScene] = useState(() => openScene(props.initialScene));
  const [link] = useState(() => createDocumentLink(editor, initialScene.elements));
  const { store } = link;
  const elements = useSyncExternalStore(store.subscribe, store.getElements);
  const { tool } = useDrawingToolsState(tools);
  const { workspaceRef, worldRef, viewportRef, zoom, ...viewport } = useViewport();
  const { setViewport, toCanvasPoint, toClientPoint, panBy } = viewport;
  const pageRef = useRef<HTMLDivElement>(null);

  const pagePositionRef = useRef<Point>(initialScene.pagePosition);
  const [pagePosition, setPagePosition] = useState<Point>(initialScene.pagePosition);
  const { isLocked, toggleLock } = usePageLock(documentId);
  const [saveStatus, setSaveStatus] = useState<CanvasSaveStatus>('saved');
  const [editingDrawingId, setEditingDrawingId] = useState<string | null>(null);
  const [blockDrag, setBlockDrag] = useState<BlockDrag | null>(null);
  const [dropIndicator, setDropIndicator] = useState<DropIndicator | null>(null);
  const [isSpacePressed, setIsSpacePressed] = useState(false);

  const savedDocumentIdsRef = useRef<ReadonlySet<string> | null>(null);
  savedDocumentIdsRef.current ??= elementIdsInHtml(props.initialContentHtml);
  const onSceneSavedRef = useRef(props.onSceneSaved);
  onSceneSavedRef.current = props.onSceneSaved;

  const [saver] = useState(() =>
    createCanvasSaver({
      initialElements: initialScene.elements,
      buildScene: (savedCanvasElements) => ({
        version: SCENE_VERSION,
        elements: elementsToSaveOnCanvas({
          canvasElements: store.getElements(),
          savedCanvasElements,
          documentIds: link.getDocumentIds(),
          savedDocumentIds: savedDocumentIdsRef.current!,
        }),
        pagePosition: pagePositionRef.current,
      }),
      save: async (scene) => {
        await api.saveCanvas(documentId, scene);
        onSceneSavedRef.current(scene);
      },
      onStatusChange: setSaveStatus,
    }),
  );

  useEffect(() => link.connect(), [link]);
  useEffect(() => {
    if (!canEdit) {
      return;
    }
    const stopWatching = store.subscribe(saver.queue);
    return () => {
      stopWatching();
      // Leaving the editor: the status bar is gone, so a failure has nowhere to be shown.
      void saver.flush().catch(() => undefined);
    };
  }, [canEdit, saver, store]);

  // Warn before closing the tab while drawings are not yet stored, as the document does for its text.
  useEffect(() => {
    const warnAboutUnsavedDrawings = (event: BeforeUnloadEvent) => {
      if (saver.hasUnsavedChanges()) {
        event.preventDefault();
      }
    };
    window.addEventListener('beforeunload', warnAboutUnsavedDrawings);
    return () => window.removeEventListener('beforeunload', warnAboutUnsavedDrawings);
  }, [saver]);

  // Not cleared on unmount: the document's last save, sent while leaving, still needs it.
  useEffect(() => {
    saveGuardRef.current = {
      beforeDocumentSave: async (contentHtml) => {
        const mustWait = mustDocumentWaitForCanvas({
          canvasElements: store.getElements(),
          savedCanvasElements: saver.getSavedElements(),
          documentIds: elementIdsInHtml(contentHtml),
          savedDocumentIds: savedDocumentIdsRef.current!,
        });
        if (mustWait) {
          await saver.flush();
        }
      },
      afterDocumentSave: (contentHtml) => {
        const canvasIds = new Set(store.getElements().map(({ id }) => id));
        savedDocumentIdsRef.current = elementIdsInHtml(contentHtml);
        // Copies kept on the server while their document was not saved yet can go now.
        const hasLeftovers = saver
          .getSavedElements()
          .some(({ id }) => savedDocumentIdsRef.current!.has(id) && !canvasIds.has(id));
        if (hasLeftovers) {
          saver.queue();
        }
      },
    };
  }, [saveGuardRef, saver, store]);

  // Undo in the document can remove the drawing being edited.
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
  function placeNewElement(element: DrawingElement): boolean {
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
    link.addToDocument(toDrawingCoordinates([element], editedFrame ?? drop.frame), place);
    setEditingDrawingId(place.drawingId);
    return true;
  }

  function moveSelectionToDocument(clientY: number, movedElements: readonly DrawingElement[]) {
    const { place, frame } = findDropPlace(editor, clientY, { canJoinDrawings: true });
    link.moveToDocument(toDrawingCoordinates(movedElements, frame), place);
  }

  const surface = useDrawingSurface({
    tools,
    canEdit,
    elements,
    getElements: store.getElements,
    commit: store.commit,
    undo: store.undo,
    redo: store.redo,
    toSurfacePoint: toCanvasPoint,
    getScale: () => viewportRef.current.zoom,
    placeNewElement,
    onMoveOver: ({ clientX, clientY }) =>
      setDropIndicator(
        isOverPage(clientX, clientY) ? findDropPlace(editor, clientY, { canJoinDrawings: true }).indicator : null,
      ),
    onMoveDrop: ({ clientX, clientY }, movedElements) => {
      if (!isOverPage(clientX, clientY)) {
        return false;
      }
      moveSelectionToDocument(clientY, movedElements);
      return true;
    },
    onMoveEnd: () => setDropIndicator(null),
  });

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
          moveDrawingBlock(editor, drawingId, place.blockIndex);
        } else {
          const origin = originAt(endEvent);
          const canvasElements = translateElements(drawing.elements, origin.x, origin.y);
          link.moveToCanvas(drawingId, canvasElements);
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
    },
    [tools],
  );
  const draggedDrawingId = blockDrag?.drawingId ?? null;
  const drawingBlocks = useMemo<DrawingBlocks>(
    () => ({
      tools,
      zoom,
      editingDrawingId,
      draggedDrawingId,
      editDrawing,
      startBlockDrag: (...dragArguments) => startBlockDragRef.current(...dragArguments),
    }),
    [tools, zoom, editingDrawingId, draggedDrawingId, editDrawing],
  );

  const centerOnPage = useCallback(
    (position: Point) => setViewport(viewportCenteredOnPage(position, workspaceRef.current?.clientWidth ?? 1200)),
    [setViewport, workspaceRef],
  );
  // Start with the page centered, whatever position it was saved at.
  useLayoutEffect(() => centerOnPage(pagePositionRef.current), [centerOnPage]);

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

  function updatePagePosition(position: Point) {
    pagePositionRef.current = position;
    setPagePosition(position);
  }

  function startPageDrag(event: React.PointerEvent) {
    if (isLocked || event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const pressedAt = { x: event.clientX, y: event.clientY };
    const positionAtStart = pagePositionRef.current;
    trackPointer(event.pointerId, {
      onMove: (moveEvent) => {
        const distance = { x: moveEvent.clientX - pressedAt.x, y: moveEvent.clientY - pressedAt.y };
        updatePagePosition(movePage(positionAtStart, distance, viewportRef.current.zoom));
      },
      onEnd: saver.queue,
      onCancel: () => updatePagePosition(positionAtStart),
    });
  }

  /** Editors move the page back to its original spot; viewers just recenter on the saved layout. */
  function resetPagePosition() {
    const hasMoved = pagePositionRef.current.x !== PAGE_ORIGIN.x || pagePositionRef.current.y !== PAGE_ORIGIN.y;
    if (canEdit && hasMoved) {
      updatePagePosition(PAGE_ORIGIN);
      saver.queue();
    }
    centerOnPage(pagePositionRef.current);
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
                  'print-hidden mb-1 flex w-full items-center justify-center rounded-t-md py-1 text-xs text-ink-faint ' +
                  (isLocked ? 'cursor-not-allowed' : 'cursor-grab hover:bg-sheet/70 hover:text-ink-muted active:cursor-grabbing')
                }
              >
                {isLocked ? 'Page locked' : '⠿ Drag to move page'}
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

      <CanvasZoomControls
        zoom={zoom}
        onZoom={viewport.zoomTo}
        history={
          canEdit ? { canUndo: store.canUndo(), canRedo: store.canRedo(), onUndo: store.undo, onRedo: store.redo } : null
        }
      />
      <CanvasControls
        isLocked={isLocked}
        canEdit={canEdit}
        canvasSaveStatus={saveStatus}
        onToggleLock={toggleLock}
        onResetPosition={resetPagePosition}
        onPrint={props.onPrint}
        onExportMarkdown={props.onExportMarkdown}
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
