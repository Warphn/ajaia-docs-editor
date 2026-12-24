import type { Editor } from '@tiptap/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DrawingTextEditor } from '../../drawing/DrawingTextEditor';
import { combinedBounds } from '../../drawing/model/geometry';
import type { Bounds, DrawingElement } from '../../drawing/model/types';
import { ElementsLayer, InteractionLayer } from '../../drawing/SurfaceLayers';
import { useDrawingSurface } from '../../drawing/use-drawing-surface';
import { PAGE_CONTENT_WIDTH_PX } from '../page-format';
import { commitDrawing, findDrawing } from './document-drawings';
import type { DrawingBlocks } from './drawing-blocks-context';
import { clientToDrawing, drawingFrameIn, ORIGIN_MARKER_SIZE } from './drawing-frame';

/** Space around the drawing inside its block, in drawing units. */
export const DRAWING_PADDING = 12;
const NO_BOUNDS: Bounds = { x: 0, y: 0, width: 0, height: 0 };

interface DrawingBlockEditorProps {
  editor: Editor;
  drawingId: string;
  elements: readonly DrawingElement[];
  blocks: DrawingBlocks;
}

/**
 * Edits a drawing in its place in the document. The drawing stays where it was displayed when editing
 * started: only the block around it grows, so nothing jumps under the pointer.
 */
export function DrawingBlockEditor({ editor, drawingId, elements, blocks }: DrawingBlockEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const bounds = combinedBounds(elements) ?? NO_BOUNDS;
  const [initialBounds] = useState(bounds);
  const [availableWidth, setAvailableWidth] = useState(PAGE_CONTENT_WIDTH_PX);
  // Drawings inside quotes and lists have less room than the page.
  useLayoutEffect(() => setAvailableWidth(containerRef.current?.clientWidth || PAGE_CONTENT_WIDTH_PX), []);

  const naturalWidth = initialBounds.width + 2 * DRAWING_PADDING;
  const scale = Math.min(1, availableWidth / naturalWidth);
  const growthAbove = Math.max(0, initialBounds.y - bounds.y);
  const bottom = Math.max(initialBounds.y + initialBounds.height, bounds.y + bounds.height);
  const originX = (availableWidth - naturalWidth * scale) / 2 + (DRAWING_PADDING - initialBounds.x) * scale;
  const originY = (DRAWING_PADDING + growthAbove - initialBounds.y) * scale;
  const height = originY + (bottom + DRAWING_PADDING) * scale;

  const frame = () => drawingFrameIn(containerRef.current) ?? { left: 0, top: 0, scale: 1 };
  const surface = useDrawingSurface({
    tools: blocks.tools,
    canEdit: true,
    elements,
    placedElementId: blocks.placedElementId,
    getElements: () => findDrawing(editor.state.doc, drawingId)?.elements ?? [],
    commit: (nextElements) => commitDrawing(editor, drawingId, nextElements),
    undo: () => editor.commands.undo(),
    redo: () => editor.commands.redo(),
    toSurfacePoint: (clientX, clientY) => clientToDrawing(clientX, clientY, frame()),
    getScale: () => frame().scale,
    focus: () => containerRef.current?.focus({ preventScroll: true }),
    onExit: () => {
      blocks.editDrawing(null);
      editor.commands.focus(undefined, { scrollIntoView: false });
    },
  });

  useEffect(() => containerRef.current?.focus({ preventScroll: true }), []);

  return (
    <div
      ref={containerRef}
      data-drawing-editing
      tabIndex={-1}
      aria-label="Editing drawing"
      role="group"
      className="drawing-block-editor"
      style={{ height }}
      onPointerDown={(event) => {
        event.stopPropagation();
        containerRef.current?.focus({ preventScroll: true });
        surface.handlePointerDown(event);
      }}
      onMouseDown={(event) => !(event.target instanceof HTMLTextAreaElement) && event.preventDefault()}
      onDoubleClick={(event) => {
        event.stopPropagation();
        surface.handleDoubleClick(event);
      }}
      onKeyDown={surface.handleKeyDown}
    >
      <div
        className="absolute left-0 top-0 origin-top-left"
        style={{ transform: `translate(${originX}px, ${originY}px) scale(${scale})` }}
      >
        <svg className="drawing-layer" aria-hidden="true">
          <rect data-drawing-origin width={ORIGIN_MARKER_SIZE} height={ORIGIN_MARKER_SIZE} fill="none" />
        </svg>
        <ElementsLayer surface={surface} elements={elements} />
        <InteractionLayer surface={surface} elements={elements} scale={scale * blocks.zoom} />
        {surface.editedText && (
          <DrawingTextEditor
            key={surface.editedText.element.id}
            element={surface.editedText.element}
            onFinish={surface.finishTextEditing}
          />
        )}
      </div>
    </div>
  );
}
