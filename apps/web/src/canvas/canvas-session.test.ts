import { Editor } from '@tiptap/react';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { ApiError, api } from '../api/client';
import { shape } from '../drawing/model/test-elements';
import type { DrawingElement } from '../drawing/model/types';
import { createEditorExtensions } from '../editor/editor-extensions';
import { createCanvasSession } from './canvas-session';

const openEditors: Editor[] = [];

function drawingBlock(elements: readonly DrawingElement[]): string {
  const block = document.createElement('div');
  block.dataset.type = 'drawing';
  block.dataset.drawingId = 'block';
  block.dataset.drawing = JSON.stringify(elements);
  return block.outerHTML;
}

function openDocument({ canvas = [] as DrawingElement[], contentHtml = '<p>Text</p>' } = {}) {
  const editor = new Editor({ extensions: createEditorExtensions(), content: contentHtml });
  openEditors.push(editor);
  const onConflict = vi.fn();
  const session = createCanvasSession({
    editor,
    documentId: 'document',
    canEdit: true,
    snapshot: { scene: { version: 2, elements: canvas, pagePosition: { x: 0, y: 0 } }, revision: 'loaded' },
    contentHtml,
    onConflict,
  });
  const place = { drawingId: 'new-block', blockIndex: 1, isExistingDrawing: false };
  const canvasIds = () => session.link.store.getElements().map(({ id }) => id);
  return { editor, session, onConflict, place, canvasIds, store: session.link.store };
}

describe('createCanvasSession', () => {
  let saveCanvas: MockInstance<typeof api.saveCanvas>;
  const savedIds = () => saveCanvas.mock.lastCall![1].elements.map(({ id }) => id);

  beforeEach(() => {
    vi.useFakeTimers();
    let saveCount = 0;
    saveCanvas = vi.spyOn(api, 'saveCanvas').mockImplementation(async (_documentId, scene) => {
      saveCount += 1;
      return { scene, revision: `saved-${saveCount}` };
    });
  });
  afterEach(() => {
    openEditors.splice(0).forEach((editor) => editor.destroy());
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('bases each save on the revision the previous one returned', async () => {
    const { session, store } = openDocument();
    store.commit([shape('a')]);
    await session.saver.flush();
    store.commit([shape('a'), shape('b')]);
    await session.saver.flush();
    expect(saveCanvas.mock.calls.map(([, , baseRevision]) => baseRevision)).toEqual(['loaded', 'saved-1']);
  });

  it('stops saving when someone else changed the drawings, and holds the document too', async () => {
    const { session, onConflict, store } = openDocument({ contentHtml: drawingBlock([shape('a')]) });
    saveCanvas.mockRejectedValue(new ApiError(409, 'CONFLICT', 'Changed by someone else'));
    session.link.moveToCanvas('block', [shape('a')]);
    await expect(session.beforeDocumentSave('<p></p>')).rejects.toThrow('Changed by someone else');
    expect(onConflict).toHaveBeenCalledTimes(1);

    store.commit([shape('a'), shape('b')]);
    await vi.runAllTimersAsync();
    expect(saveCanvas).toHaveBeenCalledTimes(1);
  });

  it('keeps the canvas copy of a drawing found in both places until the document is saved', async () => {
    // Someone moved "a" out of the document after this copy of the document was loaded.
    const contentHtml = drawingBlock([shape('a')]);
    const { session, store, canvasIds } = openDocument({ canvas: [shape('a'), shape('b')], contentHtml });
    expect(canvasIds()).toEqual(['b']);
    store.commit([shape('b', { x: 50 })]);
    await session.saver.flush();
    expect(savedIds()).toEqual(['a', 'b']);

    session.afterDocumentSave(contentHtml);
    await vi.runAllTimersAsync();
    expect(savedIds()).toEqual(['b']);
  });

  it('does not bring back a drawing deleted from the document while its canvas copy was still saved', async () => {
    const contentHtml = `<p>Text</p>${drawingBlock([shape('a')])}`;
    const { editor, session } = openDocument({ canvas: [shape('a')], contentHtml });
    editor.commands.setContent('<p>Text</p>');
    session.afterDocumentSave('<p>Text</p>');
    await vi.runAllTimersAsync();
    expect(savedIds()).toEqual([]);
  });

  it('brings a drawing back when the move is undone in the text, with the canvas out of sight', async () => {
    const { editor, session, place, canvasIds } = openDocument({ canvas: [shape('a')] });
    session.link.moveToDocument([shape('a')], place);
    expect(canvasIds()).toEqual([]);
    // No canvas component is mounted here, as in a narrow window.
    editor.commands.undo();
    await vi.runAllTimersAsync();
    expect(canvasIds()).toEqual(['a']);
    expect(savedIds()).toEqual(['a']);
  });
});
