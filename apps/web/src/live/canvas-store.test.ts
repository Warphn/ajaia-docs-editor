import { describe, expect, it, vi } from 'vitest';
import { line, shape } from '../drawing/model/test-elements';
import type { DrawingElement } from '../drawing/model/types';
import { createCanvasStore } from './canvas-store';
import { createUndoManager, livePartsOf } from './live-document';
import { copyOf, createDocumentWith, synchronize } from './test-people';

function setUp(...elements: DrawingElement[]) {
  const state = createDocumentWith([], elements);
  const open = () => {
    const liveDocument = copyOf(state);
    const undoManager = createUndoManager(liveDocument);
    const store = createCanvasStore(liveDocument, undoManager);
    const change = (id: string, changes: Partial<DrawingElement>) =>
      store.commit(store.getElements().map((element) => (element.id === id ? ({ ...element, ...changes } as DrawingElement) : element)));
    return { liveDocument, undoManager, store, change, ids: () => store.getElements().map(({ id }) => id) };
  };
  const [alice, bob] = [open(), open()];
  return { alice, bob, synchronize: () => synchronize(alice.liveDocument, bob.liveDocument) };
}

describe('createCanvasStore', () => {
  it('undoes and redoes one gesture at a time, however fast they come', () => {
    const { store, undoManager, ids } = setUp().alice;
    store.commit([shape('a')]);
    store.commit([shape('a'), shape('b')]);
    undoManager.undo();
    expect(ids()).toEqual(['a']);
    undoManager.undo();
    expect(ids()).toEqual([]);
    undoManager.redo();
    undoManager.redo();
    expect(ids()).toEqual(['a', 'b']);
  });

  it('puts a deleted element back in its layer', () => {
    const { store, undoManager, ids } = setUp(shape('back'), shape('middle'), shape('front')).alice;
    store.commit(store.getElements().filter(({ id }) => id !== 'middle'));
    undoManager.undo();
    expect(ids()).toEqual(['back', 'middle', 'front']);
  });

  it('keeps the reference of elements that did not change, so they do not render again', () => {
    const { store, change } = setUp(shape('a'), shape('b')).alice;
    const before = store.getElements()[1];
    change('a', { x: 50 });
    expect(store.getElements()[1]).toBe(before);
  });

  it('tells listeners about changes made here and by others', () => {
    const { alice, bob, synchronize } = setUp(shape('a'));
    const listener = vi.fn();
    alice.store.subscribe(listener);
    alice.change('a', { x: 1 });
    expect(listener).toHaveBeenCalledTimes(1);
    synchronize();
    bob.change('a', { x: 2 });
    synchronize();
    expect(listener).toHaveBeenCalledTimes(2);
    expect(alice.store.getElements()[0]!.x).toBe(2);
  });

  it('merges changes two people made to different elements at the same time', () => {
    const { alice, bob, synchronize } = setUp(shape('a'), shape('b'), shape('c'));
    alice.change('a', { x: 10 });
    alice.store.commit(alice.store.getElements().filter(({ id }) => id !== 'c'));
    bob.change('b', { x: 20 });
    bob.store.commit([...bob.store.getElements(), shape('d')]);
    synchronize();
    expect(alice.store.getElements()).toEqual([shape('a', { x: 10 }), shape('b', { x: 20 }), shape('d')]);
    expect(bob.store.getElements()).toEqual(alice.store.getElements());
  });

  it('shows everyone the same order when two people add elements at the same time', () => {
    const { alice, bob, synchronize } = setUp(shape('a'));
    alice.store.commit([...alice.store.getElements(), shape('from-alice')]);
    bob.store.commit([...bob.store.getElements(), shape('from-bob')]);
    synchronize();
    expect(alice.ids()).toEqual(bob.ids());
    expect(alice.ids()).toHaveLength(3);
  });

  it('keeps an arrow attached when someone else moves its shape', () => {
    const { alice, bob, synchronize } = setUp(shape('a'), line('arrow', { x: 300, startId: null, endId: 'a' }));
    const arrowEnd = () => {
      const arrow = bob.store.getElements()[1]!;
      return arrow.x + arrow.width;
    };
    const before = arrowEnd();
    alice.change('a', { x: 600 });
    synchronize();
    expect(arrowEnd()).toBeGreaterThan(before);
  });

  it('leaves out an element that cannot be drawn', () => {
    const { alice } = setUp(shape('a'));
    livePartsOf(alice.liveDocument).canvas.set('broken', { element: { id: 'broken' } as DrawingElement, order: 5 });
    expect(alice.ids()).toEqual(['a']);
  });
});
