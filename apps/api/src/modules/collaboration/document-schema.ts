import { getSchema, Node, type Extensions } from '@tiptap/core';
import Image from '@tiptap/extension-image';
import { FontFamily, TextStyle } from '@tiptap/extension-text-style';
import StarterKit from '@tiptap/starter-kit';

/**
 * The editor's document format, without its interface. It mirrors
 * apps/web/src/editor/editor-extensions.ts: the shared example in /fixtures/live-document.json is
 * checked by the tests of both apps, so they cannot drift apart.
 */
const MermaidDiagram = Node.create({
  name: 'mermaidDiagram',
  group: 'block',
  atom: true,
  addAttributes() {
    return {
      source: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-source') ?? '',
        renderHTML: (attributes) => ({ 'data-source': attributes.source as string }),
      },
    };
  },
  parseHTML: () => [{ tag: 'div[data-type="mermaid"]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', { ...HTMLAttributes, 'data-type': 'mermaid' }],
});

const DrawingBlock = Node.create({
  name: 'drawing',
  group: 'block',
  atom: true,
  addAttributes() {
    return {
      drawingId: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-drawing-id'),
        renderHTML: (attributes) => ({ 'data-drawing-id': attributes.drawingId as string }),
      },
      elements: {
        default: [],
        // Stored HTML was validated when it was saved, so its JSON is always readable.
        parseHTML: (element) => JSON.parse(element.getAttribute('data-drawing') ?? '[]') as unknown,
        renderHTML: (attributes) => ({ 'data-drawing': JSON.stringify(attributes.elements) }),
      },
    };
  },
  parseHTML: () => [{ tag: 'div[data-type="drawing"]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', { ...HTMLAttributes, 'data-type': 'drawing' }],
});

/** Keeps the mark of pictures that show a drawing included before drawings became editable blocks. */
const DocumentImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      drawingId: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-drawing-id'),
        renderHTML: (attributes) => (attributes.drawingId ? { 'data-drawing-id': attributes.drawingId as string } : {}),
      },
    };
  },
});

export const documentExtensions: Extensions = [
  StarterKit.configure({ heading: { levels: [1, 2, 3] }, undoRedo: false }),
  TextStyle,
  FontFamily,
  MermaidDiagram,
  DrawingBlock,
  DocumentImage.configure({ allowBase64: true, inline: false }),
];

export const documentSchema = getSchema(documentExtensions);
