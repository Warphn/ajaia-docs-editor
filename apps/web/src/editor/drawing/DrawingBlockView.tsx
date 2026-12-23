import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { Pencil } from 'lucide-react';
import { ElementView } from '../../drawing/ElementView';
import { describeDrawing } from '../../drawing/model/describe-drawing';
import { combinedBounds } from '../../drawing/model/geometry';
import type { DrawingElement } from '../../drawing/model/types';
import { useDrawingBlocks } from './drawing-blocks-context';
import { ORIGIN_MARKER_SIZE } from './drawing-frame';
import { DrawingBlockEditor, DRAWING_PADDING } from './DrawingBlockEditor';

/** The drawing as readers see it. The viewBox makes it shrink with the page, on phones and in print. */
export function StaticDrawing({ elements }: { elements: readonly DrawingElement[] }) {
  const bounds = combinedBounds(elements) ?? { x: 0, y: 0, width: 0, height: 0 };
  const width = bounds.width + 2 * DRAWING_PADDING;
  const height = bounds.height + 2 * DRAWING_PADDING;
  return (
    <svg
      role="img"
      aria-label={describeDrawing(elements)}
      width={width}
      height={height}
      viewBox={`${bounds.x - DRAWING_PADDING} ${bounds.y - DRAWING_PADDING} ${width} ${height}`}
      className="drawing-static"
    >
      <rect data-drawing-origin width={ORIGIN_MARKER_SIZE} height={ORIGIN_MARKER_SIZE} fill="none" />
      {elements.map((element) => (
        <ElementView key={element.id} element={element} />
      ))}
    </svg>
  );
}

export function DrawingBlockView({ node, editor, getPos, selected }: NodeViewProps) {
  const blocks = useDrawingBlocks();
  const { drawingId, elements } = node.attrs as { drawingId: string; elements: readonly DrawingElement[] };
  const canEdit = editor.isEditable && blocks !== null;
  const isEditing = canEdit && blocks.editingDrawingId === drawingId;

  function selectBlock() {
    const position = getPos();
    if (position !== undefined) {
      editor.chain().setNodeSelection(position).focus(undefined, { scrollIntoView: false }).run();
    }
  }

  function handlePointerDown(event: React.PointerEvent) {
    if (canEdit && !isEditing && event.button === 0) {
      blocks.startBlockDrag(event, drawingId, selectBlock);
    }
  }

  return (
    <NodeViewWrapper
      as="figure"
      contentEditable={false}
      data-drawing-block={drawingId}
      data-state={isEditing ? 'editing' : selected ? 'selected' : 'idle'}
      data-dragged={blocks?.draggedDrawingId === drawingId || undefined}
      className={'drawing-block group' + (canEdit ? ' drawing-block-editable' : '')}
      onPointerDown={handlePointerDown}
      // Keeps the browser from starting a text selection under the drag.
      onMouseDown={(event: React.MouseEvent) => canEdit && !isEditing && event.preventDefault()}
      onDoubleClick={() => canEdit && !isEditing && blocks.editDrawing(drawingId)}
    >
      {isEditing ? (
        <DrawingBlockEditor editor={editor} drawingId={drawingId} elements={elements} blocks={blocks} />
      ) : (
        <StaticDrawing elements={elements} />
      )}
      {canEdit && !isEditing && (
        <button
          type="button"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => blocks.editDrawing(drawingId)}
          className="print-hidden absolute right-2 top-2 inline-flex items-center gap-1.5 rounded-md border border-line bg-sheet px-2 py-1 text-xs font-medium text-ink-muted opacity-0 shadow-sm hover:text-ink focus:opacity-100 group-hover:opacity-100"
        >
          <Pencil size={13} aria-hidden="true" />
          Edit drawing
        </button>
      )}
    </NodeViewWrapper>
  );
}
