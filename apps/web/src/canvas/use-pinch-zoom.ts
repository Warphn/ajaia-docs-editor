import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { Point } from '../drawing/model/types';
import { cancelActiveGestures } from '../drawing/pointer-gesture';

type FingerPair = readonly [Point, Point];

/**
 * Two fingers on a touch screen zoom and pan, whatever the active tool. Returns the handler that must see
 * every press first, so the second finger ends what the first one started instead of drawing.
 */
export function usePinchZoom(pinch: (previous: FingerPair, next: FingerPair) => void) {
  const fingersRef = useRef(new Map<number, Point>());

  useEffect(() => {
    const fingers = fingersRef.current;
    const fingerPair = (): FingerPair | null => {
      const [first, second] = [...fingers.values()];
      return first && second ? [first, second] : null;
    };
    const moveFinger = (event: PointerEvent) => {
      if (!fingers.has(event.pointerId)) {
        return;
      }
      const previous = fingerPair();
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const next = fingerPair();
      if (previous && next) {
        pinch(previous, next);
      }
    };
    const liftFinger = (event: PointerEvent) => void fingers.delete(event.pointerId);
    window.addEventListener('pointermove', moveFinger);
    window.addEventListener('pointerup', liftFinger);
    window.addEventListener('pointercancel', liftFinger);
    return () => {
      window.removeEventListener('pointermove', moveFinger);
      window.removeEventListener('pointerup', liftFinger);
      window.removeEventListener('pointercancel', liftFinger);
    };
  }, [pinch]);

  return useCallback((event: ReactPointerEvent) => {
    const fingers = fingersRef.current;
    if (event.pointerType !== 'touch') {
      return;
    }
    if (fingers.size < 2) {
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }
    if (fingers.size === 2) {
      event.stopPropagation();
      event.preventDefault();
      cancelActiveGestures();
    }
  }, []);
}
