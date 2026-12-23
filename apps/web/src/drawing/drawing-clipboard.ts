import { duplicateElements } from './model/create-element';
import { translateElements } from './model/transform';
import type { DrawingElement } from './model/types';

/** Offset of each paste, so the copy does not hide the original. */
const PASTE_OFFSET = 16;
let copiedElements: readonly DrawingElement[] = [];

/** Kept in memory: enough to copy between the canvas, document blocks and other documents in this tab. */
export function copyElements(elements: readonly DrawingElement[]) {
  copiedElements = elements;
}

export function pasteElements(): DrawingElement[] {
  const pastedElements = translateElements(duplicateElements(copiedElements), PASTE_OFFSET, PASTE_OFFSET);
  // The next paste lands further away instead of on top of this one.
  copiedElements = pastedElements;
  return pastedElements;
}
