import * as Y from 'yjs';
import { describe, expect, it } from 'vitest';
import { livePartsOf } from './live-document.js';
import { resolveDuplicates } from './resolve-duplicates.js';

function setUp(drawings: string[][], canvasIds: string[] = []) {
  const liveDocument = new Y.Doc();
  const { content, canvas } = livePartsOf(liveDocument);
  for (const ids of drawings) {
    const drawing = new Y.XmlElement('drawing');
    drawing.setAttribute('elements', ids.map((id) => ({ id })) as never);
    content.push([drawing]);
  }
  canvasIds.forEach((id, order) => canvas.set(id, { element: { id }, order } as never));
  resolveDuplicates(liveDocument, 'test');
  return {
    drawings: content.toArray().map((node) => ((node as Y.XmlElement).getAttribute('elements') as never as { id: string }[]).map(({ id }) => id)),
    canvasIds: [...canvas.keys()],
  };
}

describe('resolveDuplicates', () => {
  it('leaves shapes that are in one place alone', () => {
    expect(setUp([['a'], ['b', 'c']], ['d'])).toEqual({ drawings: [['a'], ['b', 'c']], canvasIds: ['d'] });
  });

  it('keeps the first of two drawings with the same shapes', () => {
    expect(setUp([['a', 'b'], ['a', 'b']]).drawings).toEqual([['a', 'b']]);
  });

  it('keeps the other shapes of a drawing that shares only some', () => {
    expect(setUp([['a'], ['a', 'b']]).drawings).toEqual([['a'], ['b']]);
  });

  it('removes from the canvas what is already in the document', () => {
    expect(setUp([['a']], ['a', 'b'])).toEqual({ drawings: [['a']], canvasIds: ['b'] });
  });

  it('gives drawings that came back with the same id different ones', () => {
    const liveDocument = new Y.Doc();
    const { content } = livePartsOf(liveDocument);
    for (const id of ['a', 'b']) {
      const drawing = new Y.XmlElement('drawing');
      drawing.setAttribute('drawingId', 'same');
      drawing.setAttribute('elements', [{ id }] as never);
      content.push([drawing]);
    }
    resolveDuplicates(liveDocument, 'test');
    const drawingIds = content.toArray().map((node) => (node as Y.XmlElement).getAttribute('drawingId'));
    expect(drawingIds[0]).toBe('same');
    expect(drawingIds[1]).not.toBe('same');
  });

  it('removes a drawing that came back without its shapes', () => {
    const liveDocument = new Y.Doc();
    const { content } = livePartsOf(liveDocument);
    content.push([new Y.XmlElement('drawing')]);
    resolveDuplicates(liveDocument, 'test');
    expect(content.length).toBe(0);
  });
});
