import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { Pencil } from 'lucide-react';
import type { DrawingElement } from '../../drawing/model/types';
import { StaticDrawing } from '../../drawing/StaticDrawing';
import { useDrawingBlocks } from './drawing-blocks-context';
import { DrawingBlockEditor } from './DrawingBlockEditor';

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
