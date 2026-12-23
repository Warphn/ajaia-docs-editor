import { Minus, Plus, Redo2, Undo2 } from 'lucide-react';

const ZOOM_STEP = 1.2;

interface CanvasZoomControlsProps {
  zoom: number;
  onZoom: (zoom: number) => void;
  /** Undo and redo of the drawings around the page; null for viewers. */
  history: { canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void } | null;
}

/** Floating canvas controls, bottom-left. */
export function CanvasZoomControls({ zoom, onZoom, history }: CanvasZoomControlsProps) {
  const buttonClasses =
    'inline-flex h-8 min-w-8 items-center justify-center rounded-md px-1.5 text-sm text-ink-muted transition-colors hover:bg-canvas hover:text-ink disabled:opacity-35';
  return (
    <div className="print-hidden absolute bottom-4 left-4 z-5 flex items-center gap-1 rounded-lg border border-line bg-sheet p-1 shadow-sm">
      <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => onZoom(zoom / ZOOM_STEP)} className={buttonClasses}>
        <Minus size={15} aria-hidden="true" />
      </button>
      <button type="button" title="Reset zoom" onClick={() => onZoom(1)} className={`${buttonClasses} w-13 tabular-nums`}>
        {Math.round(zoom * 100)}%
      </button>
      <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => onZoom(zoom * ZOOM_STEP)} className={buttonClasses}>
        <Plus size={15} aria-hidden="true" />
      </button>
      {history && (
        <>
          <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-line" />
          <button type="button" aria-label="Undo on canvas" title="Undo on canvas" onClick={history.onUndo} disabled={!history.canUndo} className={buttonClasses}>
            <Undo2 size={15} aria-hidden="true" />
          </button>
          <button type="button" aria-label="Redo on canvas" title="Redo on canvas" onClick={history.onRedo} disabled={!history.canRedo} className={buttonClasses}>
            <Redo2 size={15} aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  );
}
