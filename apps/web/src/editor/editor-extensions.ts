import Image from '@tiptap/extension-image';
import { FontFamily, TextStyle } from '@tiptap/extension-text-style';
import { Placeholder } from '@tiptap/extensions';
import StarterKit from '@tiptap/starter-kit';
import { DrawingBlock, TransferMarker } from './drawing/drawing-block-extension';
import { MermaidDiagram } from './mermaid/mermaid-diagram-extension';

/**
 * Image node that keeps data-drawing-id: it marks pictures of drawings included in documents before
 * drawings became editable blocks.
 */
const DocumentImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      drawingId: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-drawing-id'),
        renderHTML: (attributes) => (attributes.drawingId ? { 'data-drawing-id': attributes.drawingId } : {}),
      },
    };
  },
});

/**
 * Editor features. Keep in sync with the API's HTML sanitizer allowlist
 * (apps/api/src/lib/sanitize-html.ts): anything the editor produces must survive sanitization.
 */
export function createEditorExtensions() {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: { openOnClick: false, autolink: true },
    }),
    Placeholder.configure({ placeholder: 'Start writing…' }),
    TextStyle,
    FontFamily,
    MermaidDiagram,
    DrawingBlock,
    TransferMarker,
    // Pictures from imported .docx files, and drawings included before they became blocks (SVG data URIs).
    DocumentImage.configure({ allowBase64: true, inline: false, HTMLAttributes: { class: 'document-image' } }),
  ];
}
