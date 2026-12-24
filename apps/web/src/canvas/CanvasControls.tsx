import { Crosshair, Lock, LockOpen, Minus, Plus } from 'lucide-react';
import { Divider, ToolbarButton } from '../components/ToolbarButton';

const ZOOM_STEP = 1.2;

interface CanvasControlsProps {
  zoom: number;
  isLocked: boolean;
  canEdit: boolean;
  onZoom: (zoom: number) => void;
  onToggleLock: () => void;
  onResetPosition: () => void;
}

/** What part of the canvas is on screen, and where the page sits on it. Floats at the bottom right. */
export function CanvasControls({ zoom, isLocked, canEdit, onZoom, onToggleLock, onResetPosition }: CanvasControlsProps) {
  return (
    <div role="group" aria-label="View" className="floating-panel print-hidden absolute bottom-4 right-4 z-5 flex items-center p-1">
      <ToolbarButton icon={Minus} label="Zoom out" onClick={() => onZoom(zoom / ZOOM_STEP)} />
      <button
        type="button"
        title="Reset zoom"
        onClick={() => onZoom(1)}
        className="h-8 w-13 rounded-md text-sm tabular-nums text-ink-muted transition-colors hover:bg-canvas hover:text-ink"
      >
        {Math.round(zoom * 100)}%
      </button>
      <ToolbarButton icon={Plus} label="Zoom in" onClick={() => onZoom(zoom * ZOOM_STEP)} />
      <Divider />
      <ToolbarButton icon={Crosshair} label={canEdit ? 'Reset position' : 'Recenter'} onClick={onResetPosition} />
      {canEdit && (
        <ToolbarButton icon={isLocked ? Lock : LockOpen} label={isLocked ? 'Unlock page' : 'Lock page'} isActive={isLocked} onClick={onToggleLock} />
      )}
    </div>
  );
}
