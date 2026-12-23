import { describe, expect, it, vi } from 'vitest';
import { createDrawingStore, type TransferReference } from './drawing-store';
import { line, shape } from './test-elements';

const ids = (store: ReturnType<typeof createDrawingStore>) => store.getElements().map(({ id }) => id);

describe('createDrawingStore', () => {
  it('undoes and redoes one gesture at a time', () => {
    const store = createDrawingStore([]);
    store.commit([shape('a')]);
    store.commit([shape('a'), shape('b')]);
    store.undo();
    expect(ids(store)).toEqual(['a']);
    store.undo();
    expect(ids(store)).toEqual([]);
    expect(store.canUndo()).toBe(false);
    store.redo();
    store.redo();
    expect(ids(store)).toEqual(['a', 'b']);
  });

  it('puts a deleted element back in its layer', () => {
    const store = createDrawingStore([shape('back'), shape('middle'), shape('front')]);
    store.commit(store.getElements().filter(({ id }) => id !== 'middle'));
    store.undo();
    expect(ids(store)).toEqual(['back', 'middle', 'front']);
  });

  it('forgets the redo steps after a new gesture', () => {
    const store = createDrawingStore([]);
    store.commit([shape('a')]);
    store.undo();
    store.commit([shape('b')]);
    expect(store.canRedo()).toBe(false);
  });

  it('ignores a gesture that changed nothing', () => {
    const store = createDrawingStore([shape('a')]);
    store.commit(store.getElements());
    expect(store.canUndo()).toBe(false);
  });

  it('restores the arrow attachment when a deleted shape comes back', () => {
    const store = createDrawingStore([shape('a'), shape('b', { x: 300 }), line('arrow', { startId: 'a', endId: 'b' })]);
    const attachedArrow = store.getElements()[2];
    store.commit(store.getElements().filter(({ id }) => id !== 'b'));
    expect(store.getElements()[1]).toMatchObject({ endId: null });
    store.undo();
    expect(store.getElements()[2]).toEqual(attachedArrow);
  });

  it('keeps elements the document changed outside this history', () => {
    const store = createDrawingStore([]);
    store.commit([shape('a')]);
    store.applyExternally([...store.getElements(), shape('from-document')]);
    store.undo();
    expect(ids(store)).toEqual(['from-document']);
  });

  it('never redoes an element that now lives in the document', () => {
    const documentIds = new Set<string>();
    const store = createDrawingStore([], { isInDocument: (id) => documentIds.has(id) });
    store.commit([shape('a')]);
    store.undo();
    documentIds.add('a');
    store.redo();
    expect(ids(store)).toEqual([]);
  });

  it('asks the document to follow when a transfer is undone', () => {
    const onReplayTransfer = vi.fn();
    const store = createDrawingStore([shape('a')], { onReplayTransfer });
    const transfer: TransferReference = {
      direction: 'toDocument',
      place: { drawingId: 'drawing', blockIndex: 0, isExistingDrawing: false },
      documentElements: [shape('a')],
      canvasElements: [shape('a')],
    };
    store.commit([], transfer);
    store.undo();
    expect(onReplayTransfer).toHaveBeenCalledWith(transfer, 'undo');
    expect(ids(store)).toEqual(['a']);
  });
});
