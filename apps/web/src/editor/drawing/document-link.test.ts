import { Editor } from '@tiptap/react';
import { TextSelection } from '@tiptap/pm/state';
import { afterEach, describe, expect, it } from 'vitest';
import { line, shape } from '../../drawing/model/test-elements';
import { createEditorExtensions } from '../editor-extensions';
import { documentDrawings, documentElementIds, elementIdsInHtml, moveDrawingBlock } from './document-drawings';
import { createDocumentLink } from './document-link';

const openEditors: Editor[] = [];

function setUp(content = '<p>First</p><p>Second</p>') {
  const editor = new Editor({ extensions: createEditorExtensions(), content });
  openEditors.push(editor);
  const link = createDocumentLink(editor, [shape('a'), shape('b', { x: 200 }), shape('c', { x: 400 })]);
  link.connect();
  const canvasIds = () => link.store.getElements().map(({ id }) => id).sort();
  const documentIds = () => [...documentElementIds(editor.state.doc)].sort();
  const newPlace = (blockIndex = 1) => ({ drawingId: crypto.randomUUID(), blockIndex, isExistingDrawing: false });
  return { editor, link, canvasIds, documentIds, newPlace };
}

/** Types in the first paragraph. Typing with a drawing selected would replace it, as with any block. */
function typeAtStart(editor: Editor, text: string) {
  const { doc, tr } = editor.state;
  let textPosition = -1;
  doc.descendants((node, position) => {
    if (textPosition === -1 && node.isTextblock) {
      textPosition = position + 1;
    }
  });
  editor.view.dispatch(tr.setSelection(TextSelection.create(doc, textPosition)).insertText(text));
}

afterEach(() => openEditors.splice(0).forEach((editor) => editor.destroy()));

describe('moving a drawing to the document', () => {
  it('leaves the canvas and becomes a block between paragraphs', () => {
    const { editor, link, canvasIds, documentIds, newPlace } = setUp();
    link.moveToDocument([shape('a')], newPlace());
    expect(canvasIds()).toEqual(['b', 'c']);
    expect(documentIds()).toEqual(['a']);
    expect(editor.state.doc.child(1).type.name).toBe('drawing');
  });

  it('joins a drawing that is already there', () => {
    const { editor, link, newPlace } = setUp();
    const place = newPlace();
    link.moveToDocument([shape('a')], place);
    link.moveToDocument([shape('b', { x: -50, y: 0 })], { ...place, isExistingDrawing: true });
    const [drawing] = documentDrawings(editor.state.doc);
    expect(drawing!.elements.map(({ id, x }) => [id, x])).toEqual([['a', 0], ['b', -50]]);
  });

  it('returns to the canvas when undone in the document, and leaves again when redone', () => {
    const { editor, link, canvasIds, documentIds, newPlace } = setUp();
    const original = link.store.getElements()[0];
    link.moveToDocument([shape('a')], newPlace());
    editor.commands.undo();
    expect(documentIds()).toEqual([]);
    expect(link.store.getElements().find(({ id }) => id === 'a')).toEqual(original);
    editor.commands.redo();
    expect(canvasIds()).toEqual(['b', 'c']);
    expect(documentIds()).toEqual(['a']);
  });

  it('leaves the document when undone on the canvas, keeping the text written since', () => {
    const { editor, link, canvasIds, documentIds, newPlace } = setUp();
    link.moveToDocument([shape('a')], newPlace());
    typeAtStart(editor, 'New ');
    link.store.undo();
    expect(canvasIds()).toEqual(['a', 'b', 'c']);
    expect(documentIds()).toEqual([]);
    expect(editor.getText()).toContain('New First');
    link.store.redo();
    expect(documentIds()).toEqual(['a']);
    expect(canvasIds()).toEqual(['b', 'c']);
  });

  it('does not undo the text typed right after it', () => {
    const { editor, link, documentIds, newPlace } = setUp();
    link.moveToDocument([shape('a')], newPlace());
    typeAtStart(editor, 'New ');
    editor.commands.undo();
    expect(editor.getText()).not.toContain('New');
    expect(documentIds()).toEqual(['a']);
  });
});

describe('deleting a drawing from the document', () => {
  it('does not send it to the canvas, also when the deletion is redone', () => {
    const { editor, link, canvasIds, documentIds, newPlace } = setUp();
    link.moveToDocument([shape('a')], newPlace());
    const [drawing] = documentDrawings(editor.state.doc);
    editor.view.dispatch(editor.state.tr.delete(drawing!.position, drawing!.position + 1));
    expect(canvasIds()).toEqual(['b', 'c']);
    editor.commands.undo();
    expect(documentIds()).toEqual(['a']);
    editor.commands.redo();
    expect(documentIds()).toEqual([]);
    expect(canvasIds()).toEqual(['b', 'c']);
  });
});

describe('moving a drawing to the canvas', () => {
  it('removes the block and can be undone from either side', () => {
    const { editor, link, canvasIds, documentIds, newPlace } = setUp();
    const place = newPlace();
    link.moveToDocument([shape('a'), line('arrow')], place);
    link.moveToCanvas(place.drawingId, [shape('a', { x: 900 })]);
    expect(canvasIds()).toEqual(['a', 'b', 'c']);
    expect(link.store.getElements().at(-1)).toMatchObject({ id: 'a', x: 900 });
    link.store.undo();
    expect(documentIds()).toEqual(['a']);
    link.store.redo();
    expect(canvasIds()).toEqual(['a', 'b', 'c']);
    editor.commands.undo();
    expect(documentIds()).toEqual(['a']);
    expect(canvasIds()).toEqual(['b', 'c']);
  });
});

it('gives new ids to a pasted copy, so both drawings stay independent', () => {
  const { editor, link, newPlace } = setUp();
  link.moveToDocument([shape('a')], newPlace());
  const html = editor.getHTML();
  // jsdom has no ClipboardEvent, which ProseMirror would create by itself.
  editor.view.pasteHTML(html, new Event('paste') as ClipboardEvent);
  const drawings = documentDrawings(editor.state.doc);
  expect(drawings).toHaveLength(2);
  expect(new Set(drawings.map(({ drawingId }) => drawingId)).size).toBe(2);
  expect(documentElementIds(editor.state.doc).size).toBe(2);
});

it('survives saving and reopening the document', () => {
  const { editor, link, newPlace } = setUp();
  link.moveToDocument([shape('a', { label: '"quoted" <b> & more' })], newPlace());
  const html = editor.getHTML();
  expect(html).not.toContain('transfer');
  expect([...elementIdsInHtml(html)]).toEqual(['a']);
  const reopened = setUp(html);
  expect(documentDrawings(reopened.editor.state.doc)[0]!.elements).toEqual([shape('a', { label: '"quoted" <b> & more' })]);
  // The canvas still had a copy: the document wins.
  expect(reopened.canvasIds()).toEqual(['b', 'c']);
});

it('moves a block to another position in the document', () => {
  const { editor, link, newPlace } = setUp();
  const place = newPlace(0);
  link.moveToDocument([shape('a')], place);
  expect(moveDrawingBlock(editor, place.drawingId, 1)).toBe(false);
  expect(moveDrawingBlock(editor, place.drawingId, 2)).toBe(true);
  expect(documentDrawings(editor.state.doc)[0]!.blockIndex).toBe(1);
});

/** Small deterministic generator, so a failing sequence can be reproduced from its seed. */
function createRandom(seed: number) {
  let state = seed;
  return (limit: number) => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return Math.floor((state / 2_147_483_648) * limit);
  };
}

describe('any sequence of moves, undos and redos', () => {
  it.each(Array.from({ length: 60 }, (_, index) => index + 1))('never loses or duplicates an element (seed %i)', (seed) => {
    const { editor, link, canvasIds, documentIds } = setUp();
    const random = createRandom(seed);
    const steps: string[] = [];
    const actions: Record<string, () => void> = {
      moveToNewBlock: () => {
        const elements = link.store.getElements();
        if (elements.length > 0) {
          const moved = elements[random(elements.length)]!;
          link.moveToDocument([moved], { drawingId: crypto.randomUUID(), blockIndex: random(4), isExistingDrawing: false });
        }
      },
      moveToExistingBlock: () => {
        const [moved] = link.store.getElements();
        const [drawing] = documentDrawings(editor.state.doc);
        if (moved && drawing) {
          link.moveToDocument([moved], { ...drawing, isExistingDrawing: true });
        }
      },
      moveToCanvas: () => {
        const drawings = documentDrawings(editor.state.doc);
        const drawing = drawings[random(drawings.length || 1)];
        if (drawing) {
          link.moveToCanvas(drawing.drawingId, drawing.elements);
        }
      },
      moveOnCanvas: () => {
        link.store.commit(link.store.getElements().map((element) => ({ ...element, x: element.x + 1 })));
      },
      reorderBlock: () => {
        const [drawing] = documentDrawings(editor.state.doc);
        if (drawing) {
          moveDrawingBlock(editor, drawing.drawingId, random(5));
        }
      },
      type: () => typeAtStart(editor, 'x'),
      undoInDocument: () => editor.commands.undo(),
      redoInDocument: () => editor.commands.redo(),
      undoOnCanvas: () => link.store.undo(),
      redoOnCanvas: () => link.store.redo(),
    };
    const names = Object.keys(actions);
    for (let step = 0; step < 60; step += 1) {
      const name = names[random(names.length)]!;
      steps.push(name);
      actions[name]!();
      expect([...canvasIds(), ...documentIds()].sort(), steps.join(' → ')).toEqual(['a', 'b', 'c']);
    }
  });
});
