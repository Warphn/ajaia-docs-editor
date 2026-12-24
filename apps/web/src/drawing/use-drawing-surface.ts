import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { copyElements, pasteElements } from './drawing-clipboard';
import { toolForKey, type DrawingTools, type PointerPress } from './drawing-tools';
import {
  alignableBounds,
  alignmentGuides,
  alignmentOffset,
  alignmentTargets,
  type AlignmentGuide,
  type MovedAnchors,
} from './model/align';
import { attachLine, bindingTargetsOf, isBindingPoint, updateAttachedLines } from './model/arrow-binding';
import { constrainToAngle, constrainToSquare } from './model/constrain';
import { fontOf } from './model/fonts';
import { createLine, createPencil, createShape, createText, DEFAULT_STYLE, duplicateElements, restyleElement } from './model/create-element';
import { defaultSizeOf } from './model/figures';
import { boundsBetween, combinedBounds, elementAtPoint, elementBounds, elementsInArea } from './model/geometry';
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
  holdsText,
  isLine,
  isShape,
  isShapeType,
  type Bounds,
  type DrawingElement,
  type DrawingStyle,
  type LineElement,
  type PencilPoint,
  type Point,
  type ShapeElement,
  type ShapeType,
  type TextElement,
} from './model/types';
import { isDragBeyondThreshold, trackPointer } from './pointer-gesture';

export type LineEnd = 'start' | 'end';
type ScreenPoint = { clientX: number; clientY: number };
type ModifierKeys = Pick<PointerEvent, 'ctrlKey' | 'metaKey' | 'shiftKey'>;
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
  placeNewElement?: (element: DrawingElement, shouldSelect: boolean) => boolean;
  /** An element the surface's owner has just put here, to be selected as if it had been drawn here. */
  placedElementId?: string | null;
  /** Returns whether the owner would take the elements if they were released here. */
  onMoveOver?: (point: ScreenPoint) => boolean;
  /** Called when moved elements are released. Returning true means the owner took them. */
  onMoveDrop?: (point: ScreenPoint, movedElements: readonly DrawingElement[]) => boolean;
  onMoveEnd?: () => void;
  /** Whether this point shows the surface, and not something in front of it. */
  isVisibleAt?: (point: ScreenPoint) => boolean;
  /** Gives the keyboard back to the surface after a control of the toolbar took it. */
  focus: () => void;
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
  /** Lines through whatever the gesture is aligned with. */
  guides: readonly AlignmentGuide[];
}

const IDLE: Interaction = {
  draft: null,
  marquee: null,
  preview: null,
  movingIds: null,
  bindingTargetId: null,
  erasingIds: null,
  guides: [],
};
const NO_IDS: ReadonlySet<string> = new Set();
/** Distance from the pointer, in screen pixels, at which a stroke is still hit. */
const HIT_TOLERANCE = 6;
/** Distance, in screen pixels, at which elements snap to a guide. */
const ALIGNMENT_TOLERANCE = 6;
const NUDGE_BY_KEY: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

/** Style of a selection: the colors of its first element and the font of the first one with text. */
function styleOf(elements: readonly DrawingElement[]): DrawingStyle {
  const { stroke, fill, strokeWidth, dashed } = elements[0]!;
  const textHolder = elements.find(holdsText);
  return {
    stroke: stroke === 'none' ? 'ink' : stroke,
    fill,
    strokeWidth,
    dashed,
    font: textHolder ? fontOf(textHolder) : DEFAULT_STYLE.font,
    fontSize: textHolder?.fontSize ?? DEFAULT_STYLE.fontSize,
  };
}

const translateBounds = (bounds: Bounds, offset: Point): Bounds => ({
  ...bounds,
  x: bounds.x + offset.x,
  y: bounds.y + offset.y,
});

/** Sides of the selection that a resize handle moves. */
function anchorsMovedBy(handle: ResizeHandle): MovedAnchors {
  return {
    x: handle.includes('w') ? ['start'] : handle.includes('e') ? ['end'] : [],
    y: handle.includes('n') ? ['start'] : handle.includes('s') ? ['end'] : [],
  };
}

/**
 * Behavior of a drawing surface: turns pointer and keyboard input into changes to its elements.
 * The canvas and the drawings inside the document use the same one, so tools work the same in both.
 */
export function useDrawingSurface(options: DrawingSurfaceOptions) {
  const surfaceId = useId();
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const { tools, elements, placedElementId = null } = options;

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

  useEffect(() => {
    if (placedElementId !== null) {
      setSelectedIds(new Set([placedElementId]));
    }
  }, [placedElementId]);

  // The toolbar shows the style of the selection, and only one surface has a selection at a time.
  const firstSelected = selectedElements[0];
  const hasSelection = firstSelected !== undefined;
  const newText = editedText?.isNew ? editedText.element : null;
  useEffect(() => {
    // A text being typed for the first time is not selected yet, but it is what the toolbar styles.
    const styledElements = newText ? [newText] : selectedElements;
    if (styledElements.length > 0) {
      tools.claimSelection(surfaceId, styleOf(styledElements), styledElements.some(holdsText));
    } else {
      tools.releaseSelection(surfaceId);
    }
  }, [tools, surfaceId, selectedElements, newText]);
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
        const { getElements, commit, focus } = optionsRef.current;
        const restyledIds = new Set(selectedElementsRef.current.map(({ id }) => id));
        // The text box shows its own copy of the element.
        setEditedText(
          (edited) => edited && { ...edited, element: restyleElement(edited.element, change) as EditableElement },
        );
        if (restyledIds.size > 0) {
          commit(getElements().map((element) => (restyledIds.has(element.id) ? restyleElement(element, change) : element)));
          if (document.activeElement instanceof HTMLSelectElement) {
            focus();
          }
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
    if (placeNewElement?.(element, shouldSelect)) {
      return;
    }
    commit([...getElements(), element]);
    if (shouldSelect) {
      selectElements([element]);
    }
  }

  /** What the elements of a gesture can align with. Holding Ctrl or Cmd turns the alignment off. */
  function alignmentTargetsFor(event: ModifierKeys, movedIds: ReadonlySet<string>): Bounds[] {
    if (event.ctrlKey || event.metaKey) {
      return [];
    }
    const { getElements, toSurfacePoint } = optionsRef.current;
    const visibleArea = boundsBetween(toSurfacePoint(0, 0), toSurfacePoint(window.innerWidth, window.innerHeight));
    return alignmentTargets(getElements(), movedIds, visibleArea);
  }

  const alignmentTolerance = () => ALIGNMENT_TOLERANCE / optionsRef.current.getScale();

  /** Brings a moved box to the closest alignment, with the guides that explain it. */
  function alignMovedBounds(bounds: Bounds, targets: readonly Bounds[]) {
    const offset = alignmentOffset(bounds, targets, alignmentTolerance());
    return { offset, guides: alignmentGuides(translateBounds(bounds, offset), targets) };
  }

  function startMove(event: React.PointerEvent, movedIds: ReadonlySet<string>, onClick: () => void) {
    const start = toPoint(event);
    const pressedAt = { clientX: event.clientX, clientY: event.clientY };
    const elementsAtStart = optionsRef.current.getElements();
    const hasFollowers = hasFollowingLines(elementsAtStart, movedIds);
    const boundsAtStart = alignableBounds(elementsAtStart.filter(({ id }) => movedIds.has(id)));
    let isDragging = false;
    let shownGuides = '';

    const moveUntil = (moveEvent: PointerEvent): { offset: Point; guides: readonly AlignmentGuide[] } => {
      const point = toPoint(moveEvent);
      const offset = { x: point.x - start.x, y: point.y - start.y };
      const isTakenByOwner = optionsRef.current.onMoveOver?.(moveEvent) ?? false;
      if (!boundsAtStart || isTakenByOwner) {
        return { offset, guides: [] };
      }
      const targets = alignmentTargetsFor(moveEvent, movedIds);
      const alignment = alignMovedBounds(translateBounds(boundsAtStart, offset), targets);
      return {
        offset: { x: offset.x + alignment.offset.x, y: offset.y + alignment.offset.y },
        guides: alignment.guides,
      };
    };

    track(event.pointerId, {
      onMove: (moveEvent) => {
        if (!isDragging && !isDragBeyondThreshold(pressedAt, moveEvent)) {
          return;
        }
        const { offset, guides } = moveUntil(moveEvent);
        applyDragOffset(offset);
        // Moving needs no React render: only new guides, or lines that change shape, do.
        const nextGuides = JSON.stringify(guides);
        if (!isDragging || hasFollowers || nextGuides !== shownGuides) {
          const preview = hasFollowers
            ? moveElements(optionsRef.current.getElements(), movedIds, offset.x, offset.y)
            : null;
          setInteraction({ ...IDLE, movingIds: movedIds, preview, guides });
        }
        isDragging = true;
        shownGuides = nextGuides;
      },
      onEnd: (endEvent) => {
        if (!isDragging) {
          onClick();
          return;
        }
        const { getElements, commit, onMoveDrop, onMoveEnd } = optionsRef.current;
        const { offset } = moveUntil(endEvent);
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

  function startShape(event: React.PointerEvent, type: ShapeType) {
    const start = toPoint(event);
    const shape = createShape(type, start, start, tools.getState().style);
    const shapeUntil = (moveEvent: PointerEvent): { shape: ShapeElement; guides: AlignmentGuide[] } => {
      const point = toPoint(moveEvent);
      if (moveEvent.shiftKey) {
        return { shape: { ...shape, ...boundsBetween(start, constrainToSquare(start, point)) }, guides: [] };
      }
      const movedAnchors: MovedAnchors = {
        x: [point.x < start.x ? 'start' : 'end'],
        y: [point.y < start.y ? 'start' : 'end'],
      };
      const targets = alignmentTargetsFor(moveEvent, NO_IDS);
      const offset = alignmentOffset(boundsBetween(start, point), targets, alignmentTolerance(), movedAnchors);
      const bounds = boundsBetween(start, { x: point.x + offset.x, y: point.y + offset.y });
      return { shape: { ...shape, ...bounds }, guides: alignmentGuides(bounds, targets, movedAnchors) };
    };
    track(event.pointerId, {
      onMove: (moveEvent) => {
        const { shape: draft, guides } = shapeUntil(moveEvent);
        setInteraction({ ...IDLE, draft, guides });
      },
      onEnd: (endEvent) => {
        const isClick = !isDragBeyondThreshold(event, endEvent);
        setInteraction(IDLE);
        tools.selectTool('select');
        addElement(isClick ? shapeAround(shape, start) : shapeUntil(endEvent).shape, true);
      },
    });
  }

  /** The shape in its usual size, centered on a point. */
  function shapeAround(shape: ShapeElement, center: Point): ShapeElement {
    const { width, height } = defaultSizeOf(shape.type);
    return { ...shape, x: center.x - width / 2, y: center.y - height / 2, width, height };
  }

  /** Follows a figure dragged out of the library until it is released on the surface. */
  function startFigureDrag(type: ShapeType, press: PointerPress) {
    const { x, y } = toPoint(press);
    const figure = createShape(type, { x, y }, { x, y }, tools.getState().style);
    const figureAt = (moveEvent: PointerEvent): { figure: ShapeElement; guides: readonly AlignmentGuide[] } => {
      const centered = shapeAround(figure, toPoint(moveEvent));
      if (optionsRef.current.onMoveOver?.(moveEvent)) {
        return { figure: centered, guides: [] };
      }
      const { offset, guides } = alignMovedBounds(elementBounds(centered), alignmentTargetsFor(moveEvent, NO_IDS));
      return { figure: { ...centered, x: centered.x + offset.x, y: centered.y + offset.y }, guides };
    };
    const canDropAt = (moveEvent: PointerEvent) =>
      isDragBeyondThreshold(press, moveEvent) && (optionsRef.current.isVisibleAt?.(moveEvent) ?? true);

    track(press.pointerId, {
      onMove: (moveEvent) => {
        if (!canDropAt(moveEvent)) {
          setInteraction(IDLE);
          optionsRef.current.onMoveEnd?.();
          return;
        }
        const { figure: draft, guides } = figureAt(moveEvent);
        setInteraction({ ...IDLE, draft, guides });
      },
      onEnd: (endEvent) => {
        if (canDropAt(endEvent)) {
          const { figure: droppedFigure } = figureAt(endEvent);
          tools.selectTool('select');
          optionsRef.current.focus();
          addElement(droppedFigure, true);
        }
        setInteraction(IDLE);
        optionsRef.current.onMoveEnd?.();
      },
      onCancel: () => optionsRef.current.onMoveEnd?.(),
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
        addElement({ ...element, text: content, ...measureTextBlock(content, element) }, true);
      }
      return;
    }
    const applyContent = (current: DrawingElement): DrawingElement[] => {
      if (current.id !== element.id) {
        return [current];
      }
      if (current.type === 'text') {
        return isEmpty ? [] : [{ ...current, text: content, ...measureTextBlock(content, current) }];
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
    if (isShapeType(tool)) {
      startShape(event, tool);
      return;
    }
    switch (tool) {
      case 'select':
        return startSelection(event);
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
    const resizedIds = new Set(resizedElements.map(({ id }) => id));
    const bounds = combinedBounds(resizedElements);
    if (!bounds) {
      return;
    }
    const movedAnchors = anchorsMovedBy(handle);
    const resizeUntil = (moveEvent: PointerEvent) => {
      const pointer = toPoint(moveEvent);
      const shouldKeepProportions = moveEvent.shiftKey || keepsProportions(resizedElements);
      const freeBounds = resizeBounds(bounds, handle, pointer, shouldKeepProportions);
      // Aligning one side would break the proportions.
      const targets = shouldKeepProportions ? [] : alignmentTargetsFor(moveEvent, resizedIds);
      const offset = alignmentOffset(freeBounds, targets, alignmentTolerance(), movedAnchors);
      const alignedPointer = { x: pointer.x + offset.x, y: pointer.y + offset.y };
      const nextBounds = resizeBounds(bounds, handle, alignedPointer, shouldKeepProportions);
      const resized = resizeElements(resizedElements, bounds, nextBounds);
      const resizedById = new Map(resized.map((element) => [element.id, element]));
      return {
        elements: updateAttachedLines(
          optionsRef.current.getElements().map((element) => resizedById.get(element.id) ?? element),
        ),
        // A label can keep the shape taller than asked, so the guides come from the final size.
        guides: alignmentGuides(combinedBounds(resized) ?? nextBounds, targets, movedAnchors),
      };
    };
    track(event.pointerId, {
      onMove: (moveEvent) => {
        const { elements: preview, guides } = resizeUntil(moveEvent);
        setInteraction({ ...IDLE, preview, guides });
      },
      onEnd: (endEvent) => {
        if (isDragBeyondThreshold(event, endEvent)) {
          optionsRef.current.commit(resizeUntil(endEvent).elements);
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
    startFigureDrag,
    startLineEndMove,
    finishTextEditing,
    /** Whether something is under this point, to show the right cursor. */
    isOverElement: (event: ScreenPoint) =>
      elementAtPoint(optionsRef.current.getElements(), toPoint(event), hitTolerance()) !== null,
  };
}

export type DrawingSurface = ReturnType<typeof useDrawingSurface>;
