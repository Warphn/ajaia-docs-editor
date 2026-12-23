import { describe, expect, it } from 'vitest';
import { copyElements, pasteElements } from './drawing-clipboard';
import { shape } from './model/test-elements';

describe('pasteElements', () => {
  it('lands next to the original on the same surface, further away each time', () => {
    copyElements([shape('a', { x: 100, y: 100 })], 'canvas');
    expect(pasteElements('canvas', { x: 900, y: 900 })[0]).toMatchObject({ x: 116, y: 116 });
    expect(pasteElements('canvas', { x: 900, y: 900 })[0]).toMatchObject({ x: 132, y: 132 });
  });

  it('lands where the person last pressed on another surface, whose coordinates are unrelated', () => {
    copyElements([shape('a', { x: 0, y: 0, width: 100, height: 60 })], 'drawing');
    expect(pasteElements('canvas', { x: 900, y: 400 })[0]).toMatchObject({ x: 850, y: 370 });
    // Now it belongs to the canvas, so the next one steps aside.
    expect(pasteElements('canvas', { x: 900, y: 400 })[0]).toMatchObject({ x: 866, y: 386 });
  });
});
