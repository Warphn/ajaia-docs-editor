import { Shapes } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ToolbarButton } from '../components/ToolbarButton';
import { useDrawingToolsState, type DrawingTools } from './drawing-tools';
import { ElementView } from './ElementView';
import { DEFAULT_STYLE } from './model/create-element';
import { FIGURE_GROUPS, FIGURES } from './model/figures';
import type { FigureType, ShapeElement } from './model/types';
import { isDragBeyondThreshold, trackPointer } from './pointer-gesture';

const THUMBNAIL_SIZE = { width: 52, height: 40 };
const THUMBNAIL_PADDING = 6;

function FigureThumbnail({ figure }: { figure: FigureType }) {
  const { width, height } = FIGURES[figure].size;
  const sample: ShapeElement = { ...DEFAULT_STYLE, id: figure, type: figure, x: 0, y: 0, width, height, angle: 0, seed: 1, strokeWidth: 3, label: '' };
  const viewBox = [-THUMBNAIL_PADDING, -THUMBNAIL_PADDING, width + 2 * THUMBNAIL_PADDING, height + 2 * THUMBNAIL_PADDING];
  return (
    <svg {...THUMBNAIL_SIZE} viewBox={viewBox.join(' ')} aria-hidden="true">
      <ElementView element={sample} />
    </svg>
  );
}

/** Ready-made figures for software diagrams: click one and then the canvas, or drag it to its place. */
export function FigureLibrary({ tools, opensUp = false }: { tools: DrawingTools; opensUp?: boolean }) {
  const { tool } = useDrawingToolsState(tools);
  const [isOpen, setIsOpen] = useState(false);
  const [isDraggingOut, setIsDraggingOut] = useState(false);
  const libraryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!libraryRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => event.key === 'Escape' && setIsOpen(false);
    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);

  function startDrag(event: React.PointerEvent, figure: FigureType) {
    if (event.button !== 0) {
      return;
    }
    const pressedAt = { clientX: event.clientX, clientY: event.clientY };
    let hasLeft = false;
    const endDrag = () => {
      setIsDraggingOut(false);
      if (hasLeft) {
        setIsOpen(false);
      }
    };
    trackPointer(event.pointerId, {
      onMove: (moveEvent) => {
        hasLeft ||= isDragBeyondThreshold(pressedAt, moveEvent);
        setIsDraggingOut(hasLeft);
      },
      onEnd: endDrag,
      onCancel: endDrag,
    });
    tools.startFigureDrag(figure, event);
  }

  function pickFigure(figure: FigureType) {
    tools.selectTool(figure);
    setIsOpen(false);
  }

  return (
    <div ref={libraryRef} className="relative">
      <ToolbarButton
        icon={Shapes}
        label="Figure library"
        isActive={isOpen || tool in FIGURES}
        onClick={() => setIsOpen((wasOpen) => !wasOpen)}
      />
      {isOpen && (
        <div
          role="dialog"
          aria-label="Figure library"
          // Stays in the page while dragging: touch gestures end when the pressed element is removed.
          className={
            'print-hidden absolute left-0 z-20 w-88 rounded-lg border border-line bg-sheet p-3 shadow-lg ' +
            (opensUp ? 'bottom-full mb-2 ' : 'top-full mt-2 ') +
            (isDraggingOut ? 'invisible' : '')
          }
        >
          {FIGURE_GROUPS.map(({ label, figures }) => (
            <section key={label} aria-label={label} className="mb-2">
              <h3 className="mb-1 text-xs font-medium text-ink-faint">{label}</h3>
              <div className="grid grid-cols-4 gap-1">
                {figures.map((figure) => (
                  <button
                    key={figure}
                    type="button"
                    onPointerDown={(event) => startDrag(event, figure)}
                    // Keeps the browser from selecting text while dragging.
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => pickFigure(figure)}
                    className={
                      'flex touch-none flex-col items-center gap-1 rounded-md px-1 py-2 text-xs text-ink-muted hover:bg-canvas hover:text-ink ' +
                      (tool === figure ? 'bg-primary-soft' : '')
                    }
                  >
                    <FigureThumbnail figure={figure} />
                    {FIGURES[figure].label}
                  </button>
                ))}
              </div>
            </section>
          ))}
          <p className="text-xs text-ink-faint">Click a figure and then the canvas, or drag it to its place.</p>
        </div>
      )}
    </div>
  );
}
