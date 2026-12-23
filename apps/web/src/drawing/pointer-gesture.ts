/** Pointer movement, in screen pixels, that tells a drag from a click. */
export const DRAG_THRESHOLD = 4;

export interface GestureHandlers {
  onMove?: (event: PointerEvent) => void;
  onEnd?: (event: PointerEvent) => void;
  /** The browser took the pointer away or the user pressed Escape: leave everything as it was. */
  onCancel?: () => void;
}

const activeGestures = new Set<() => void>();

/** Abandons whatever the pointers are doing, for example when a second finger turns it into a pinch. */
export function cancelActiveGestures() {
  [...activeGestures].forEach((cancel) => cancel());
}

/**
 * Follows a pointer from press to release. Listens on the window, so the gesture goes on over the page,
 * the toolbar or outside the browser window.
 */
export function trackPointer(pointerId: number, handlers: GestureHandlers): () => void {
  const onMove = (event: PointerEvent) => {
    if (event.pointerId === pointerId) {
      handlers.onMove?.(event);
    }
  };
  const onEnd = (event: PointerEvent) => {
    if (event.pointerId === pointerId) {
      stop();
      handlers.onEnd?.(event);
    }
  };
  const cancel = () => {
    stop();
    handlers.onCancel?.();
  };
  const onPointerCancel = (event: PointerEvent) => {
    if (event.pointerId === pointerId) {
      cancel();
    }
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      cancel();
    }
  };
  function stop() {
    activeGestures.delete(cancel);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onEnd);
    window.removeEventListener('pointercancel', onPointerCancel);
    window.removeEventListener('keydown', onKeyDown, true);
  }
  activeGestures.add(cancel);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onEnd);
  window.addEventListener('pointercancel', onPointerCancel);
  window.addEventListener('keydown', onKeyDown, true);
  return stop;
}

/** Whether the pointer has moved enough since `start` to count as a drag. */
export function isDragBeyondThreshold(start: { clientX: number; clientY: number }, event: PointerEvent): boolean {
  return Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) >= DRAG_THRESHOLD;
}
