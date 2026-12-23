import { describe, expect, it } from 'vitest';
import { elementsToSaveOnCanvas, mustDocumentWaitForCanvas, withoutDocumentElements } from './save-safety';
import { shape } from './test-elements';

const moved = shape('moved');
const other = shape('other');

describe('moving to the document', () => {
  const state = { canvasElements: [other], savedCanvasElements: [moved, other], documentIds: new Set(['moved']) };

  it('keeps saving the element on the canvas until the document is saved', () => {
    expect(elementsToSaveOnCanvas({ ...state, savedDocumentIds: new Set() })).toEqual([moved, other]);
  });

  it('drops it from the canvas once the document has it', () => {
    expect(elementsToSaveOnCanvas({ ...state, savedDocumentIds: new Set(['moved']) })).toEqual([other]);
  });

  it('does not bring back an element the user deleted', () => {
    expect(elementsToSaveOnCanvas({ ...state, documentIds: new Set(), savedDocumentIds: new Set() })).toEqual([other]);
  });
});

describe('moving to the canvas', () => {
  const state = { canvasElements: [moved], documentIds: new Set<string>(), savedDocumentIds: new Set(['moved']) };

  it('makes the document wait until the canvas is saved', () => {
    expect(mustDocumentWaitForCanvas({ ...state, savedCanvasElements: [] })).toBe(true);
    expect(mustDocumentWaitForCanvas({ ...state, savedCanvasElements: [moved] })).toBe(false);
  });

  it('does not hold back a document whose drawing was deleted', () => {
    expect(mustDocumentWaitForCanvas({ ...state, canvasElements: [], savedCanvasElements: [] })).toBe(false);
  });
});

it('resolves a duplicate in favor of the document', () => {
  expect(withoutDocumentElements([moved, other], new Set(['moved']))).toEqual([other]);
});
