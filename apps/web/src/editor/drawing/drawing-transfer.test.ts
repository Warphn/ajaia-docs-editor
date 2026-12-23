import { TextSelection } from '@tiptap/pm/state';
import type { Editor } from '@tiptap/react';
import { afterEach, describe, expect, it } from 'vitest';
import { line, shape } from '../../drawing/model/test-elements';
import { copyOf, createDocumentWith, openAs, synchronize, type OpenDocument } from '../../live/test-people';
import { commitDrawing, documentDrawings, documentElementIds, type DocumentPlace } from './document-drawings';

const openDocuments: OpenDocument[] = [];
const PARAGRAPHS = ['First', 'Second'];
const SHAPES = [shape('a'), shape('b', { x: 200 }), shape('c', { x: 400 })];

function open(state: Uint8Array) {
  const openDocument = openAs(copyOf(state));
  openDocuments.push(openDocument);
  return openDocument;
}

const newPlace = (blockIndex = 1): DocumentPlace => ({ drawingId: crypto.randomUUID(), blockIndex, isExistingDrawing: false });
const setUp = () => open(createDocumentWith(PARAGRAPHS, SHAPES));

/** Two people with the same document open. */
function setUpTwoPeople() {
  const state = createDocumentWith(PARAGRAPHS, SHAPES);
  const [alice, bob] = [open(state), open(state)];
  return { alice, bob, synchronize: () => synchronize(alice.liveDocument, bob.liveDocument) };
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

afterEach(() => openDocuments.splice(0).forEach(({ editor }) => editor.destroy()));

describe('moving a drawing to the document', () => {
  it('leaves the canvas and becomes a block between paragraphs', () => {
    const { editor, transfer, canvasIds, documentIds } = setUp();
    transfer.moveToDocument([shape('a')], newPlace());
    expect(canvasIds()).toEqual(['b', 'c']);
    expect(documentIds()).toEqual(['a']);
    expect(editor.state.doc.child(1).type.name).toBe('drawing');
  });

  it('joins a drawing that is already there', () => {
    const { editor, transfer } = setUp();
    const place = newPlace();
    transfer.moveToDocument([shape('a')], place);
    transfer.moveToDocument([shape('b', { x: -50, y: 0 })], { ...place, isExistingDrawing: true });
    const [drawing] = documentDrawings(editor.state.doc);
    expect(drawing!.elements.map(({ id, x }) => [id, x])).toEqual([['a', 0], ['b', -50]]);
  });

  it('returns to the canvas when undone in the document, and leaves again when redone', () => {
    const { editor, store, transfer, canvasIds, documentIds } = setUp();
    const original = store.getElements()[0];
    transfer.moveToDocument([shape('a')], newPlace());
    editor.commands.undo();
    expect(documentIds()).toEqual([]);
    expect(store.getElements().find(({ id }) => id === 'a')).toEqual(original);
    editor.commands.redo();
    expect(canvasIds()).toEqual(['b', 'c']);
    expect(documentIds()).toEqual(['a']);
  });

  it('leaves the document again when undone after more text was written', () => {
    const { editor, transfer, undoManager, canvasIds, documentIds } = setUp();
    transfer.moveToDocument([shape('a')], newPlace());
    typeAtStart(editor, 'New ');
    undoManager.undo();
    expect(documentIds()).toEqual(['a']);
    undoManager.undo();
    expect(canvasIds()).toEqual(['a', 'b', 'c']);
    expect(documentIds()).toEqual([]);
    undoManager.redo();
    undoManager.redo();
    expect(documentIds()).toEqual(['a']);
    expect(canvasIds()).toEqual(['b', 'c']);
    expect(editor.getText()).toContain('New First');
  });

  it('does not undo the text typed right after it', () => {
    const { editor, transfer, documentIds } = setUp();
    transfer.moveToDocument([shape('a')], newPlace());
    typeAtStart(editor, 'New ');
    editor.commands.undo();
    expect(editor.getText()).not.toContain('New');
    expect(documentIds()).toEqual(['a']);
  });
});

describe('deleting a drawing from the document', () => {
  it('does not send it to the canvas, also when the deletion is redone', () => {
    const { editor, transfer, canvasIds, documentIds } = setUp();
    transfer.moveToDocument([shape('a')], newPlace());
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
    const { editor, store, transfer, undoManager, canvasIds, documentIds } = setUp();
    const place = newPlace();
    transfer.moveToDocument([shape('a')], place);
    transfer.addToDocument([line('arrow')], { ...place, isExistingDrawing: true });
    transfer.moveToCanvas(place.drawingId, { x: 900, y: 0 });
    expect(canvasIds()).toEqual(['a', 'arrow', 'b', 'c']);
    expect(store.getElements().find(({ id }) => id === 'a')!.x).toBeGreaterThanOrEqual(900);
    undoManager.undo();
    expect(documentIds()).toEqual(['a', 'arrow']);
    undoManager.redo();
    expect(canvasIds()).toEqual(['a', 'arrow', 'b', 'c']);
    editor.commands.undo();
    expect(documentIds()).toEqual(['a', 'arrow']);
    expect(canvasIds()).toEqual(['b', 'c']);
  });
});

it('gives new ids to a pasted copy, so both drawings stay independent', () => {
  const { editor, transfer } = setUp();
  transfer.moveToDocument([shape('a')], newPlace());
  const html = editor.getHTML();
  // jsdom has no ClipboardEvent, which ProseMirror would create by itself.
  editor.view.pasteHTML(html, new Event('paste') as ClipboardEvent);
  const drawings = documentDrawings(editor.state.doc);
  expect(drawings).toHaveLength(2);
  expect(new Set(drawings.map(({ drawingId }) => drawingId)).size).toBe(2);
  expect(documentElementIds(editor.state.doc).size).toBe(2);
});

it('moves a block to another position in the document', () => {
  const { editor, transfer } = setUp();
  const place = newPlace(0);
  transfer.moveToDocument([shape('a')], place);
  transfer.moveInDocument(place.drawingId, 1);
  expect(documentDrawings(editor.state.doc)[0]!.blockIndex).toBe(0);
  transfer.moveInDocument(place.drawingId, 2);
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

/** Things a person can do, picked at random. */
function randomActionsOf(person: OpenDocument, random: (limit: number) => number): Record<string, () => void> {
  const { editor, store, transfer, undoManager } = person;
  const firstDrawing = () => documentDrawings(editor.state.doc)[0];
  return {
    moveToNewBlock: () => {
      const elements = store.getElements();
      if (elements.length > 0) {
        transfer.moveToDocument([elements[random(elements.length)]!], newPlace(random(4)));
      }
    },
    moveToExistingBlock: () => {
      const [moved] = store.getElements();
      const drawing = firstDrawing();
      if (moved && drawing) {
        transfer.moveToDocument([moved], { ...drawing, isExistingDrawing: true });
      }
    },
    moveToCanvas: () => {
      const drawings = documentDrawings(editor.state.doc);
      const drawing = drawings[random(drawings.length || 1)];
      if (drawing) {
        transfer.moveToCanvas(drawing.drawingId, { x: 0, y: 0 });
      }
    },
    moveOnCanvas: () => store.commit(store.getElements().map((element) => ({ ...element, x: element.x + 1 }))),
    changeInDocument: () => {
      const drawing = firstDrawing();
      if (drawing) {
        commitDrawing(editor, drawing.drawingId, drawing.elements.map((element) => ({ ...element, x: element.x + 1 })));
      }
    },
    reorderBlock: () => {
      const drawing = firstDrawing();
      if (drawing) {
        transfer.moveInDocument(drawing.drawingId, random(5));
      }
    },
    type: () => typeAtStart(editor, 'x'),
    undo: () => undoManager.undo(),
    redo: () => undoManager.redo(),
  };
}

const SEEDS = Array.from({ length: 60 }, (_, index) => index + 1);

describe('any sequence of moves, undos and redos', () => {
  it.each(SEEDS)('never loses or duplicates an element (seed %i)', (seed) => {
    const person = setUp();
    const random = createRandom(seed);
    const actions = Object.entries(randomActionsOf(person, random));
    const steps: string[] = [];
    for (let step = 0; step < 60; step += 1) {
      const [name, act] = actions[random(actions.length)]!;
      steps.push(name);
      act();
      expect([...person.canvasIds(), ...person.documentIds()].sort(), steps.join(' → ')).toEqual(['a', 'b', 'c']);
    }
  });

  it.each(SEEDS)('never loses an element when two people take turns (seed %i)', (seed) => {
    const { alice, bob, synchronize } = setUpTwoPeople();
    const random = createRandom(seed);
    const people = { alice: Object.entries(randomActionsOf(alice, random)), bob: Object.entries(randomActionsOf(bob, random)) };
    const steps: string[] = [];
    for (let step = 0; step < 60; step += 1) {
      const name = random(2) === 0 ? 'alice' : 'bob';
      const [action, act] = people[name][random(people[name].length)]!;
      steps.push(`${name}: ${action}`);
      act();
      synchronize();
      const present = new Set([...alice.canvasIds(), ...alice.documentIds()]);
      expect([...present].sort(), steps.join(' → ')).toEqual(['a', 'b', 'c']);
      expect(bob.editor.getHTML()).toBe(alice.editor.getHTML());
      expect(bob.store.getElements()).toEqual(alice.store.getElements());
    }
  });
});

describe('undoing changes that are not moves', () => {
  it('removes a shape drawn on the page instead of sending it to the canvas', () => {
    const { transfer, undoManager, canvasIds, documentIds } = setUp();
    transfer.addToDocument([shape('new')], newPlace());
    undoManager.undo();
    expect(documentIds()).toEqual([]);
    expect(canvasIds()).toEqual(['a', 'b', 'c']);
    undoManager.redo();
    expect(documentIds()).toEqual(['new']);
  });
});

describe('two people at the same time', () => {
  it('keeps a shape whose move is redone after someone else changed the drawing it goes to', () => {
    const { alice, bob, synchronize } = setUpTwoPeople();
    const place = newPlace();
    bob.transfer.moveToDocument([shape('b')], place);
    synchronize();
    alice.transfer.moveToDocument([shape('a')], { ...place, isExistingDrawing: true });
    alice.undoManager.undo();
    synchronize();
    commitDrawing(bob.editor, place.drawingId, [shape('b', { x: 900 })]);
    synchronize();
    alice.undoManager.redo();
    synchronize();
    expect([...bob.canvasIds(), ...bob.documentIds()].sort()).toEqual(['a', 'b', 'c']);
  });

  it('keeps both when each moves a different shape into the document', () => {
    const { alice, bob, synchronize } = setUpTwoPeople();
    alice.transfer.moveToDocument([shape('a')], newPlace(0));
    bob.transfer.moveToDocument([shape('b')], newPlace(2));
    synchronize();
    expect(alice.documentIds()).toEqual(['a', 'b']);
    expect(alice.canvasIds()).toEqual(['c']);
    expect(bob.editor.getHTML()).toBe(alice.editor.getHTML());
  });

  it('shows a drawing once when it was changed by someone else and its move is undone', () => {
    const { alice, bob, synchronize } = setUpTwoPeople();
    const place = newPlace(0);
    alice.transfer.moveToDocument([shape('a')], place);
    synchronize();
    alice.transfer.moveInDocument(place.drawingId, 3);
    synchronize();
    commitDrawing(bob.editor, place.drawingId, [shape('a', { x: 5 })]);
    synchronize();
    alice.undoManager.undo();
    synchronize();
    expect(documentDrawings(bob.editor.state.doc)).toHaveLength(1);
    expect(bob.documentIds()).toEqual(['a']);
  });

  it('keeps a shape someone adds to a drawing while it is being dragged out', () => {
    const { alice, bob, synchronize } = setUpTwoPeople();
    const place = newPlace();
    alice.transfer.moveToDocument([shape('a')], place);
    synchronize();
    bob.transfer.moveToDocument([shape('b')], { ...place, isExistingDrawing: true });
    synchronize();
    alice.transfer.moveToCanvas(place.drawingId, { x: 0, y: 0 });
    synchronize();
    expect(bob.canvasIds()).toEqual(['a', 'b', 'c']);
  });

  it('undoes only what the person did', () => {
    const { alice, bob, synchronize } = setUpTwoPeople();
    typeAtStart(alice.editor, 'Alice ');
    synchronize();
    typeAtStart(bob.editor, 'Bob ');
    bob.store.commit(bob.store.getElements().filter(({ id }) => id !== 'c'));
    synchronize();
    alice.undoManager.undo();
    synchronize();
    expect(bob.editor.getText()).toContain('Bob ');
    expect(bob.editor.getText()).not.toContain('Alice ');
    expect(alice.canvasIds()).toEqual(['a', 'b']);
  });

  it('keeps a shape someone else added to a drawing when the drawing is undone', () => {
    const { alice, bob, synchronize } = setUpTwoPeople();
    const place = newPlace();
    alice.transfer.moveToDocument([shape('a')], place);
    synchronize();
    bob.transfer.moveToDocument([shape('b')], { ...place, isExistingDrawing: true });
    synchronize();
    alice.undoManager.undo();
    synchronize();
    expect(bob.documentIds()).toContain('b');
  });
});
