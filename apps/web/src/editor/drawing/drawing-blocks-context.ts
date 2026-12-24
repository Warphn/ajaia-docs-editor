import { createContext, useContext } from 'react';
import type { DrawingTools } from '../../drawing/drawing-tools';

/** What the canvas offers to the drawings inside the document. */
export interface DrawingBlocks {
  tools: DrawingTools;
  /** Canvas zoom, which also scales the page. */
  zoom: number;
  editingDrawingId: string | null;
  /** Element just drawn over the page, which the drawing being edited starts with selected. */
  placedElementId: string | null;
  draggedDrawingId: string | null;
  editDrawing: (drawingId: string | null) => void;
  /** Follows a press on a drawing: a drag moves it in the page or out to the canvas, a click calls back. */
  startBlockDrag: (event: React.PointerEvent, drawingId: string, onClick: () => void) => void;
}

export const DrawingBlocksContext = createContext<DrawingBlocks | null>(null);

/** Null on small screens, where drawings are read-only. */
export function useDrawingBlocks(): DrawingBlocks | null {
  return useContext(DrawingBlocksContext);
}
