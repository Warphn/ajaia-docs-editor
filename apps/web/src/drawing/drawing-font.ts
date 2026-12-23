import { useSyncExternalStore } from 'react';

let isFontReady = false;
const listeners = new Set<() => void>();

let fontLoading: Promise<void> | null = null;

async function loadFont() {
  try {
    await document.fonts.load('20px Excalifont');
  } catch {
    // Without the font file, drawings stay readable in the fallback family.
  }
  isFontReady = true;
  listeners.forEach((notify) => notify());
}

/** Resolves when texts can be measured with the drawing font. */
export function whenDrawingFontIsReady(): Promise<void> {
  fontLoading ??= loadFont();
  return fontLoading;
}

function subscribe(listener: () => void) {
  if (listeners.size === 0 && !isFontReady && typeof document !== 'undefined' && 'fonts' in document) {
    void whenDrawingFontIsReady();
  }
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Re-renders wrapped texts once the drawing font arrives: line breaks depend on its glyph widths. */
export function useDrawingFont(): boolean {
  return useSyncExternalStore(subscribe, () => isFontReady);
}
