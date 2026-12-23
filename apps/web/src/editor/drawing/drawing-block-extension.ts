import { Extension, mergeAttributes, Node, ReactNodeViewRenderer } from '@tiptap/react';
import { Fragment, Slice, type Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin } from '@tiptap/pm/state';
import { duplicateElements } from '../../drawing/model/create-element';
import { parseDrawingElements } from '../../drawing/model/parse-elements';
import type { DrawingElement } from '../../drawing/model/types';
import { DrawingBlockView } from './DrawingBlockView';

export const DRAWING_BLOCK = 'drawing';

const serializedElements = new WeakMap<readonly DrawingElement[], string>();

/** The document is serialized on every keystroke; unchanged drawings reuse their JSON. */
function serializeElements(elements: readonly DrawingElement[]): string {
  const cachedJson = serializedElements.get(elements);
  if (cachedJson !== undefined) {
    return cachedJson;
  }
  const json = JSON.stringify(elements);
  serializedElements.set(elements, json);
  return json;
}

/** A pasted drawing is a new drawing: two copies sharing ids would be mistaken for the same one. */
function withNewDrawingIds(fragment: Fragment): Fragment {
  const nodes: ProseMirrorNode[] = [];
  fragment.forEach((node) => {
    if (node.type.name === DRAWING_BLOCK) {
      const elements = duplicateElements(node.attrs.elements as readonly DrawingElement[]);
      nodes.push(node.type.create({ drawingId: crypto.randomUUID(), elements }));
    } else {
      nodes.push(node.copy(withNewDrawingIds(node.content)));
    }
  });
  return Fragment.fromArray(nodes);
}

/**
 * An editable drawing between two blocks of text. Stored in HTML as
 * <div data-type="drawing" data-drawing-id="…" data-drawing="[elements as JSON]"></div>. The elements
 * use the drawing's own coordinates, and the API validates them before saving.
 */
export const DrawingBlock = Node.create({
  name: DRAWING_BLOCK,
  group: 'block',
  atom: true,
  selectable: true,
  // Dragging is handled by the canvas, which also accepts the drawing outside the page.
  draggable: false,

  addAttributes() {
    return {
      drawingId: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-drawing-id') || crypto.randomUUID(),
        renderHTML: (attributes) => ({ 'data-drawing-id': attributes.drawingId as string }),
      },
      elements: {
        default: [],
        parseHTML: (element) => parseDrawingElements(element.getAttribute('data-drawing')),
        renderHTML: (attributes) => ({ 'data-drawing': serializeElements(attributes.elements as DrawingElement[]) }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="drawing"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'drawing' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(DrawingBlockView, {
      // The view handles its own pointer and keyboard input; while idle, keys still reach the editor
      // so the selected drawing can be deleted or copied like any other block.
      stopEvent: ({ event }) => {
        const isEditing = event.target instanceof Element && event.target.closest('[data-drawing-editing]') !== null;
        return isEditing || /^(pointer|mouse|dblclick|click|drag)/.test(event.type);
      },
      ignoreMutation: () => true,
    });
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          transformPasted: (slice) => new Slice(withNewDrawingIds(slice.content), slice.openStart, slice.openEnd),
        },
      }),
    ];
  },
});

/**
 * Remembers in the document which transfer between canvas and document happened last. Being part of the
 * document, it travels with the editor's undo and redo, which is how the canvas learns that a transfer
 * was undone rather than its drawing deleted. Never written to the saved HTML.
 */
export const TransferMarker = Extension.create({
  name: 'transferMarker',
  addGlobalAttributes() {
    return [{ types: ['doc'], attributes: { transferId: { default: null, rendered: false } } }];
  },
});
