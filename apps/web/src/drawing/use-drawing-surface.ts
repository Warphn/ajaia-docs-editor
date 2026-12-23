import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { copyElements, pasteElements } from './drawing-clipboard';
import { toolForKey, type DrawingTools } from './drawing-tools';
import { attachLine, bindingTargetsOf, isBindingPoint, updateAttachedLines } from './model/arrow-binding';
import { constrainToAngle, constrainToSquare } from './model/constrain';
import { createLine, createPencil, createShape, createText, duplicateElements, restyleElements } from './model/create-element';
import { boundsBetween, combinedBounds, elementAtPoint, elementsInArea } from './model/geometry';
import { hasFollowingLines, moveElements } from './model/move';
import { measureTextBlock } from './model/text-layout';
import {
  growToFitLabel,
  keepsProportions,
  resizeBounds,
  resizeElements,
  translateElements,
  withAbsolutePoints,
  type ResizeHandle,
} from './model/transform';
import {
  isLine,
  isShape,
  type Bounds,
  type DrawingElement,
  type DrawingStyle,
  type LineElement,
  type PencilPoint,
  type Point,
  type ShapeElement,
  type TextElement,
} from './model/types';
import { isDragBeyondThreshold, trackPointer } from './pointer-gesture';

export type LineEnd = 'start' | 'end';
type ScreenPoint = { clientX: number; clientY: number };
type EditableElement = ShapeElement | TextElement;

export interface DrawingSurfaceOptions {
  tools: DrawingTools;
  canEdit: boolean;
  elements: readonly DrawingElement[];
  /** Always the latest elements, also before React renders the last change. */
  getElements: () => readonly DrawingElement[];
  /** Stores the result of one finished gesture (one undo step). */
  commit: (elements: readonly DrawingElement[]) => void;
  undo: () => void;
  redo: () => void;
  toSurfacePoint: (clientX: number, clientY: number) => Point;
  /** Screen pixels per drawing unit. */
  getScale: () => number;
  /** Escape was pressed with nothing left to cancel. */
  onExit?: () => void;
  /** Gives the surface's owner the chance to put a new element somewhere else (canvas → document). */
  placeNewElement?: (element: DrawingElement) => boolean;
  onMoveOver?: (point: ScreenPoint) => void;
  /** Called when moved elements are released. Returning true means the owner took them. */
  onMoveDrop?: (point: ScreenPoint, movedElements: readonly DrawingElement[]) => boolean;
  onMoveEnd?: () => void;
}

/** What a gesture in progress shows. Nothing here is saved until the gesture ends. */
interface Interaction {
  draft: DrawingElement | null;
  marquee: Bounds | null;
  /** Elements as they would be if the gesture ended now. */
  preview: readonly DrawingElement[] | null;
  /** Elements drawn in the drag layer, which moves without rendering React. */
  movingIds: ReadonlySet<string> | null;
  bindingTargetId: string | null;
  erasingIds: ReadonlySet<string> | null;
}

const IDLE: Interaction = {
  draft: null,
  marquee: null,
  preview: null,
  movingIds: null,
  bindingTargetId: null,
  erasingIds: null,
};
const NO_IDS: ReadonlySet<string> = new Set();
/** Distance from the pointer, in screen pixels, at which a stroke is still hit. */
const HIT_TOLERANCE = 6;
/** Size of a shape created with a click instead of a drag. */
const CLICKED_SHAPE_SIZE = { width: 160, height: 80 };
const NUDGE_BY_KEY: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

function styleOf(element: DrawingElement): DrawingStyle {
  const { stroke, fill, strokeWidth, dashed } = element;
  return { stroke: stroke === 'none' ? 'ink' : stroke, fill, strokeWidth, dashed };
}

/**
 * Behavior of a drawing surface: turns pointer and keyboard input into changes to its elements.
 * The canvas and the drawings inside the document use the same one, so tools work the same in both.
 */
export function useDrawingSurface(options: DrawingSurfaceOptions) {
  const surfaceId = useId();
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const { tools, elements } = options;

  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(NO_IDS);
  const [interaction, setInteraction] = useState<Interaction>(IDLE);
  const [editedText, setEditedText] = useState<{ element: EditableElement; isNew: boolean } | null>(null);
  const dragLayerRef = useRef<SVGSVGElement>(null);
  const dragOffsetRef = useRef<Point>({ x: 0, y: 0 });
  const lastPressedAtRef = useRef<Point | null>(null);
  const stopGestureRef = useRef<(() => void) | null>(null);

  const selectedElements = useMemo(
    () => (selectedIds.size === 0 ? [] : elements.filter(({ id }) => selectedIds.has(id))),
    [elements, selectedIds],
  );
  const selectedElementsRef = useRef(selectedElements);
  selectedElementsRef.current = selectedElements;

  const clearSelection = useCallback(() => setSelectedIds((ids) => (ids.size === 0 ? ids : NO_IDS)), []);
  const selectElements = useCallback(
    (selection: readonly DrawingElement[]) => setSelectedIds(new Set(selection.map(({ id }) => id))),
    [],
  );

  // The toolbar shows the style of the selection, and only one surface has a selection at a time.
  const firstSelected = selectedElements[0];
  const hasSelection = firstSelected !== undefined;
  useEffect(() => {
    if (firstSelected) {
      tools.claimSelection(surfaceId, styleOf(firstSelected));
    } else {
      tools.releaseSelection(surfaceId);
    }
  }, [tools, surfaceId, firstSelected]);
  useEffect(() => () => tools.releaseSelection(surfaceId), [tools, surfaceId]);
  useEffect(
    () =>
      tools.subscribe(() => {
        const { selectionOwner, tool } = tools.getState();
        const isOwnedElsewhere = selectionOwner !== null && selectionOwner !== surfaceId;
        if (isOwnedElsewhere || tool !== 'select') {
          clearSelection();
        }
      }),
    [tools, surfaceId, clearSelection],
  );
  useEffect(
    () =>
      tools.onStyleApplied((change) => {
        const { getElements, commit } = optionsRef.current;
        const restyledIds = new Set(selectedElementsRef.current.map(({ id }) => id));
        if (restyledIds.size > 0) {
          commit(getElements().map((element) => (restyledIds.has(element.id) ? restyleElements([element], change)[0]! : element)));
        }
      }),
    [tools],
  );
  useEffect(() => () => stopGestureRef.current?.(), []);

  // The drag layer mounts one render after the drag starts, so it needs the offset accumulated so far.
  useLayoutEffect(() => applyDragOffset(dragOffsetRef.current), [interaction.movingIds]);

  function applyDragOffset(offset: Point) {
    dragOffsetRef.current = offset;
    if (dragLayerRef.current) {
      dragLayerRef.current.style.transform = `translate(${offset.x}px, ${offset.y}px)`;
    }
  }

  const toPoint = (event: ScreenPoint) => optionsRef.current.toSurfacePoint(event.clientX, event.clientY);
  const hitTolerance = () => HIT_TOLERANCE / optionsRef.current.getScale();

  function track(pointerId: number, handlers: Parameters<typeof trackPointer>[1]) {
    stopGestureRef.current?.();
    stopGestureRef.current = trackPointer(pointerId, {
      ...handlers,
      onCancel: () => {
        setInteraction(IDLE);
        handlers.onCancel?.();
      },
    });
  }

  /** Adds a finished element, here or wherever the surface's owner decides. */
  function addElement(element: DrawingElement, shouldSelect: boolean) {
    const { getElements, commit, placeNewElement } = optionsRef.current;
    if (placeNewElement?.(element)) {
      return;
    }
    commit([...getElements(), element]);
    if (shouldSelect) {
      selectElements([element]);
    }
  }

  function startMove(event: React.PointerEvent, movedIds: ReadonlySet<string>, onClick: () => void) {
    const start = toPoint(event);
    const pressedAt = { clientX: event.clientX, clientY: event.clientY };
    const hasFollowers = hasFollowingLines(optionsRef.current.getElements(), movedIds);
    let isDragging = false;
    const offsetAt = (moveEvent: PointerEvent): Point => {
      const point = toPoint(moveEvent);
      return { x: point.x - start.x, y: point.y - start.y };
    };
    track(event.pointerId, {
      onMove: (moveEvent) => {
        if (!isDragging && !isDragBeyondThreshold(pressedAt, moveEvent)) {
          return;
        }
        const offset = offsetAt(moveEvent);
        applyDragOffset(offset);
        if (!isDragging || hasFollowers) {
          const preview = hasFollowers
            ? moveElements(optionsRef.current.getElements(), movedIds, offset.x, offset.y)
            : null;
          setInteraction({ ...IDLE, movingIds: movedIds, preview });
        }
        isDragging = true;
        optionsRef.current.onMoveOver?.(moveEvent);
      },
      onEnd: (endEvent) => {
        if (!isDragging) {
          onClick();
          return;
        }
        const { getElements, commit, onMoveDrop, onMoveEnd } = optionsRef.current;
        const offset = offsetAt(endEvent);
        const movedElements = moveElements(getElements(), movedIds, offset.x, offset.y);
        const isTakenByOwner = onMoveDrop?.(endEvent, movedElements.filter(({ id }) => movedIds.has(id)));
        if (!isTakenByOwner) {
          commit(movedElements);
        }
        setInteraction(IDLE);
        onMoveEnd?.();
      },
      onCancel: () => optionsRef.current.onMoveEnd?.(),
    });
  }

  function startMarquee(event: React.PointerEvent) {
    const start = toPoint(event);
    const idsToKeep = event.shiftKey ? selectedIds : NO_IDS;
    if (!event.shiftKey) {
      clearSelection();
    }
    track(event.pointerId, {
      onMove: (moveEvent) => {
        const marquee = boundsBetween(start, toPoint(moveEvent));
        setInteraction({ ...IDLE, marquee });
        const enclosed = elementsInArea(optionsRef.current.getElements(), marquee).map(({ id }) => id);
        setSelectedIds(new Set([...idsToKeep, ...enclosed]));
      },
      onEnd: () => setInteraction(IDLE),
    });
  }

  function startSelection(event: React.PointerEvent) {
    const target = elementAtPoint(optionsRef.current.getElements(), toPoint(event), hitTolerance());
    if (!target) {
      startMarquee(event);
      return;
    }
    const wasSelected = selectedIds.has(target.id);
    if (event.shiftKey) {
      const nextIds = new Set(selectedIds);
      if (wasSelected) {
        nextIds.delete(target.id);
      } else {
        nextIds.add(target.id);
      }
      setSelectedIds(nextIds);
      return;
    }
    const movedIds = wasSelected ? selectedIds : new Set([target.id]);
    setSelectedIds(movedIds);
    // A plain click inside a multiple selection narrows it to the clicked element.
    startMove(event, movedIds, () => selectElements([target]));
  }

  function startShape(event: React.PointerEvent, type: ShapeElement['type']) {
    const start = toPoint(event);
    const shape = createShape(type, start, start, tools.getState().style);
    const shapeUntil = (moveEvent: PointerEvent): ShapeElement => {
      const point = toPoint(moveEvent);
      return { ...shape, ...boundsBetween(start, moveEvent.shiftKey ? constrainToSquare(start, point) : point) };
    };
    track(event.pointerId, {
      onMove: (moveEvent) => setInteraction({ ...IDLE, draft: shapeUntil(moveEvent) }),
      onEnd: (endEvent) => {
        const isClick = !isDragBeyondThreshold(event, endEvent);
        const { width, height } = CLICKED_SHAPE_SIZE;
        const clickedShape = { ...shape, x: start.x - width / 2, y: start.y - height / 2, width, height };
        setInteraction(IDLE);
        tools.selectTool('select');
        addElement(isClick ? clickedShape : shapeUntil(endEvent), true);
      },
    });
  }

  function attachToElements(line: LineElement): LineElement {
    return attachLine(line, new Map(optionsRef.current.getElements().map((element) => [element.id, element])));
  }

  /** The line with one end moved. The other stays attached, unless both are now on the same shape. */
  function moveLineEnd(line: LineElement, points: readonly Point[], movedEnd: LineEnd): LineElement {
    const currentElements = optionsRef.current.getElements();
    const [movedPoint, oppositePoint] = movedEnd === 'start' ? [points[0]!, points.at(-1)!] : [points.at(-1)!, points[0]!];
    const oppositeId = movedEnd === 'start' ? line.endId : line.startId;
    const opposite = currentElements.find(({ id }) => id === oppositeId);
    const isInsideOpposite = opposite !== undefined && isBindingPoint(opposite, movedPoint, hitTolerance());
    const keptId = isInsideOpposite ? null : oppositeId;
    const otherElements = currentElements.filter(({ id }) => id !== oppositeId);
    const ends = { start: movedPoint, end: oppositePoint };
    const { startId: movedId } = bindingTargetsOf(otherElements, ends, hitTolerance());
    const [startId, endId] = movedEnd === 'start' ? [movedId, keptId] : [keptId, movedId];
    return attachToElements({ ...withAbsolutePoints(line, points), startId, endId });
  }

  function startLine(event: React.PointerEvent, type: LineElement['type']) {
    const start = toPoint(event);
    const line = createLine(type, start, start, tools.getState().style);
    const lineUntil = (moveEvent: PointerEvent): LineElement => {
      const point = toPoint(moveEvent);
      const end = moveEvent.shiftKey ? constrainToAngle(start, point) : point;
      const targets = bindingTargetsOf(optionsRef.current.getElements(), { start, end }, hitTolerance());
      return attachToElements({ ...withAbsolutePoints(line, [start, end]), ...targets });
    };
    track(event.pointerId, {
      onMove: (moveEvent) => {
        const draft = lineUntil(moveEvent);
        setInteraction({ ...IDLE, draft, bindingTargetId: draft.endId });
      },
      onEnd: (endEvent) => {
        setInteraction(IDLE);
        if (isDragBeyondThreshold(event, endEvent)) {
          tools.selectTool('select');
          addElement(lineUntil(endEvent), true);
        }
      },
    });
  }

  function startPencil(event: React.PointerEvent) {
    const sampleAt = (pointerEvent: PointerEvent): PencilPoint => {
      const point = toPoint(pointerEvent);
      return [point.x, point.y, pointerEvent.pressure || 0.5];
    };
    const samples: PencilPoint[] = [sampleAt(event.nativeEvent)];
    const { id, seed } = createPencil(samples, tools.getState().style);
    const stroke = () => ({ ...createPencil(samples, tools.getState().style), id, seed });
    setInteraction({ ...IDLE, draft: stroke() });
    track(event.pointerId, {
      onMove: (moveEvent) => {
        // Browsers merge fast movements into one event; the merged samples keep curves smooth.
        const mergedEvents = moveEvent.getCoalescedEvents?.() ?? [];
        samples.push(...(mergedEvents.length > 0 ? mergedEvents : [moveEvent]).map(sampleAt));
        setInteraction({ ...IDLE, draft: stroke() });
      },
      onEnd: () => {
        setInteraction(IDLE);
        addElement(stroke(), false);
      },
    });
  }

  function startErasing(event: React.PointerEvent) {
    const erasingIds = new Set<string>();
    const eraseAt = (pointerEvent: ScreenPoint) => {
      const remaining = optionsRef.current.getElements().filter(({ id }) => !erasingIds.has(id));
      const target = elementAtPoint(remaining, toPoint(pointerEvent), hitTolerance());
      if (target) {
        erasingIds.add(target.id);
        setInteraction({ ...IDLE, erasingIds: new Set(erasingIds) });
      }
    };
    eraseAt(event);
    track(event.pointerId, {
      onMove: eraseAt,
      onEnd: () => {
        setInteraction(IDLE);
        if (erasingIds.size > 0) {
          const { getElements, commit } = optionsRef.current;
          commit(getElements().filter(({ id }) => !erasingIds.has(id)));
        }
      },
    });
  }

  function editTextOf(element: DrawingElement): boolean {
    if (element.type !== 'text' && !isShape(element)) {
      return false;
    }
    selectElements([element]);
    setEditedText({ element, isNew: false });
    return true;
  }

  function editTextAt(point: Point) {
    const target = elementAtPoint(optionsRef.current.getElements(), point, hitTolerance());
    if (target && editTextOf(target)) {
      return;
    }
    const text = createText('', point, tools.getState().style);
    clearSelection();
    // The pointer marks the middle of the first line, where people expect the caret.
    setEditedText({ element: { ...text, y: text.y - text.height / 2 }, isNew: true });
  }

  function finishTextEditing(content: string) {
    if (!editedText) {
      return;
    }
    setEditedText(null);
    const { element, isNew } = editedText;
    const { getElements, commit } = optionsRef.current;
    const isEmpty = content.trim() === '';
    if (isNew) {
      if (!isEmpty && element.type === 'text') {
        addElement({ ...element, text: content, ...measureTextBlock(content, element.fontSize) }, true);
      }
      return;
    }
    const applyContent = (current: DrawingElement): DrawingElement[] => {
      if (current.id !== element.id) {
        return [current];
      }
      if (current.type === 'text') {
        return isEmpty ? [] : [{ ...current, text: content, ...measureTextBlock(content, current.fontSize) }];
      }
      return isShape(current) ? [growToFitLabel({ ...current, label: isEmpty ? '' : content })] : [current];
    };
    const previousContent = element.type === 'text' ? element.text : element.label;
    if (content !== previousContent) {
      commit(getElements().flatMap(applyContent));
    }
  }

  function handlePointerDown(event: React.PointerEvent) {
    if (event.button !== 0 || !optionsRef.current.canEdit) {
      return;
    }
    lastPressedAtRef.current = toPoint(event);
    const { tool } = tools.getState();
    switch (tool) {
      case 'select':
        return startSelection(event);
      case 'rectangle':
      case 'diamond':
      case 'ellipse':
        return startShape(event, tool);
      case 'arrow':
      case 'line':
        return startLine(event, tool);
      case 'pencil':
        return startPencil(event);
      case 'eraser':
        return startErasing(event);
      case 'text':
        // Otherwise the browser moves the focus away from the text box that is about to open.
        event.preventDefault();
        tools.selectTool('select');
        return editTextAt(toPoint(event));
      case 'hand':
        return undefined;
    }
  }

  function handleDoubleClick(event: React.MouseEvent) {
    if (optionsRef.current.canEdit && tools.getState().tool === 'select') {
      editTextAt(toPoint(event));
    }
  }

  function startResize(event: React.PointerEvent, handle: ResizeHandle) {
    const resizedElements = selectedElementsRef.current;
    const bounds = combinedBounds(resizedElements);
    if (!bounds) {
      return;
    }
    const elementsWhenAt = (moveEvent: PointerEvent) => {
      const shouldKeepProportions = moveEvent.shiftKey || keepsProportions(resizedElements);
      const nextBounds = resizeBounds(bounds, handle, toPoint(moveEvent), shouldKeepProportions);
      const resizedById = new Map(
        resizeElements(resizedElements, bounds, nextBounds).map((element) => [element.id, element]),
      );
      return updateAttachedLines(
        optionsRef.current.getElements().map((element) => resizedById.get(element.id) ?? element),
      );
    };
    track(event.pointerId, {
      onMove: (moveEvent) => setInteraction({ ...IDLE, preview: elementsWhenAt(moveEvent) }),
      onEnd: (endEvent) => {
        if (isDragBeyondThreshold(event, endEvent)) {
          optionsRef.current.commit(elementsWhenAt(endEvent));
        }
        setInteraction(IDLE);
      },
    });
  }

  function startLineEndMove(event: React.PointerEvent, line: LineElement, movedEnd: LineEnd) {
    const originalPoints = line.points.map(([x, y]) => ({ x: line.x + x, y: line.y + y }));
    const movedLine = (moveEvent: PointerEvent) => {
      const points = [...originalPoints];
      points[movedEnd === 'start' ? 0 : points.length - 1] = toPoint(moveEvent);
      return moveLineEnd(line, points, movedEnd);
    };
    const replaceLine = (nextLine: LineElement) =>
      optionsRef.current.getElements().map((element) => (element.id === line.id ? nextLine : element));
    track(event.pointerId, {
      onMove: (moveEvent) => {
        const nextLine = movedLine(moveEvent);
        const bindingTargetId = movedEnd === 'start' ? nextLine.startId : nextLine.endId;
        setInteraction({ ...IDLE, preview: replaceLine(nextLine), bindingTargetId });
      },
      onEnd: (endEvent) => {
        if (isDragBeyondThreshold(event, endEvent)) {
          optionsRef.current.commit(replaceLine(movedLine(endEvent)));
        }
        setInteraction(IDLE);
      },
    });
  }

  function deleteSelection() {
    const { getElements, commit } = optionsRef.current;
    commit(getElements().filter(({ id }) => !selectedIds.has(id)));
    clearSelection();
  }

  function insertCopies(copies: readonly DrawingElement[]) {
    if (copies.length > 0) {
      const { getElements, commit } = optionsRef.current;
      commit([...getElements(), ...copies]);
      selectElements(copies);
    }
  }

  /** Ctrl/Cmd shortcuts. Returns whether the key was used. */
  function runCommand(key: string, isShiftPressed: boolean): boolean {
    const { getElements, undo, redo } = optionsRef.current;
    switch (key) {
      case 'z':
        (isShiftPressed ? redo : undo)();
        return true;
      case 'y':
        redo();
        return true;
      case 'a':
        selectElements(getElements());
        return true;
      case 'c':
      case 'x':
        if (selectedElements.length === 0) {
          return false;
        }
        copyElements(selectedElements, surfaceId);
        if (key === 'x') {
          deleteSelection();
        }
        return true;
      case 'v':
        insertCopies(pasteElements(surfaceId, lastPressedAtRef.current));
        return true;
      case 'd':
        insertCopies(translateElements(duplicateElements(selectedElements), 16, 16));
        return true;
      default:
        return false;
    }
  }

  /** Plain keys. Returns whether the key was used. */
  function runShortcut(event: React.KeyboardEvent): boolean {
    const nudge = NUDGE_BY_KEY[event.key];
    if (nudge && hasSelection) {
      const distance = event.shiftKey ? 10 : 1;
      const { getElements, commit } = optionsRef.current;
      commit(moveElements(getElements(), selectedIds, nudge.x * distance, nudge.y * distance));
      return true;
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && hasSelection) {
      deleteSelection();
      return true;
    }
    if (event.key === 'Enter' && selectedElements.length === 1) {
      return editTextOf(firstSelected!);
    }
    if (event.key === 'Escape') {
      if (hasSelection) {
        clearSelection();
      } else if (tools.getState().tool !== 'select') {
        tools.selectTool('select');
      } else {
        optionsRef.current.onExit?.();
      }
      return true;
    }
    const tool = toolForKey(event.key);
    if (tool) {
      tools.selectTool(tool);
    }
    return tool !== undefined;
  }

  function handleKeyDown(event: React.KeyboardEvent) {
    if (!optionsRef.current.canEdit || event.altKey) {
      return;
    }
    const isCommand = event.ctrlKey || event.metaKey;
    if (isCommand ? runCommand(event.key.toLowerCase(), event.shiftKey) : runShortcut(event)) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  return {
    selectedElements,
    interaction,
    editedText,
    dragLayerRef,
    clearSelection,
    selectElements,
    handlePointerDown,
    handleDoubleClick,
    handleKeyDown,
    startResize,
    startLineEndMove,
    finishTextEditing,
    /** Whether something is under this point, to show the right cursor. */
    isOverElement: (event: ScreenPoint) =>
      elementAtPoint(optionsRef.current.getElements(), toPoint(event), hitTolerance()) !== null,
  };
}

export type DrawingSurface = ReturnType<typeof useDrawingSurface>;
