import { useSyncExternalStore } from 'react';

let isFontReady = false;
const listeners = new Set<() => void>();

async function loadFont() {
  try {
    await document.fonts.load('20px Excalifont');
  } catch {
    // Without the font file, drawings stay readable in the fallback family.
  }
  isFontReady = true;
  listeners.forEach((notify) => notify());
}

function subscribe(listener: () => void) {
  if (listeners.size === 0 && !isFontReady && typeof document !== 'undefined' && 'fonts' in document) {
    void loadFont();
  }
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Re-renders wrapped texts once the drawing font arrives: line breaks depend on its glyph widths. */
export function useDrawingFont(): boolean {
  return useSyncExternalStore(subscribe, () => isFontReady);
}
