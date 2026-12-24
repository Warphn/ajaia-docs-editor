import { useEffect, useSyncExternalStore } from 'react';
import { FONTS } from './model/fonts';
import type { DrawingFont } from './model/types';

const readyFonts = new Set<DrawingFont>();
const loadingFonts = new Map<DrawingFont, Promise<void>>();
const listeners = new Set<() => void>();

async function loadFont(font: DrawingFont) {
  try {
    await document.fonts.load(`20px ${FONTS[font].family}`);
  } catch {
    // Without the font file, drawings stay readable in the fallback family.
  }
  readyFonts.add(font);
  listeners.forEach((notify) => notify());
}

/** Resolves when texts can be measured with this font. */
export function whenDrawingFontIsReady(font: DrawingFont = 'hand'): Promise<void> {
  const loading = loadingFonts.get(font) ?? loadFont(font);
  loadingFonts.set(font, loading);
  return loading;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Re-renders wrapped texts once their font arrives: line breaks depend on its glyph widths. */
export function useDrawingFont(font: DrawingFont): boolean {
  useEffect(() => {
    if ('fonts' in document) {
      void whenDrawingFontIsReady(font);
    }
  }, [font]);
  return useSyncExternalStore(subscribe, () => readyFonts.has(font));
}
