import { useEffect, useRef } from 'react';

/** Closes something that floats, such as a menu, on Escape or on a press outside of the returned element. */
export function useDismiss<ElementType extends HTMLElement>(isOpen: boolean, close: () => void) {
  const ref = useRef<ElementType>(null);
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) {
        closeRef.current();
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => event.key === 'Escape' && closeRef.current();
    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);
  return ref;
}
