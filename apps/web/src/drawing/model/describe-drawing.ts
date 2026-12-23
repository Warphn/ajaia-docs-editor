import type { DrawingElement } from './types';

/** Texts in the drawing, so screen readers announce more than "image". */
export function describeDrawing(elements: readonly DrawingElement[]): string {
  const texts = elements.flatMap((element) => {
    const text = 'label' in element ? element.label : element.type === 'text' ? element.text : '';
    return text ? [text.replaceAll('\n', ' ')] : [];
  });
  return texts.length > 0 ? `Drawing: ${texts.join(', ')}` : 'Drawing';
}
