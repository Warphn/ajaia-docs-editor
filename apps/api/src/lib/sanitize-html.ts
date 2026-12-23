import sanitize from 'sanitize-html';
import { drawingElementsSchema } from '../modules/canvas/drawing.schemas.js';
import { AppError } from './errors.js';

const DRAWING_BLOCK_TYPE = 'drawing';
const DRAWING_ID = /^[\w-]{1,100}$/;

/**
 * Drawing blocks carry their shapes as JSON. An invalid one is refused: stripping it, as done with
 * unknown markup, would silently delete someone's drawing.
 */
function assertValidDrawing(attributes: sanitize.Attributes) {
  let elements: unknown;
  try {
    elements = JSON.parse(attributes['data-drawing'] ?? '');
  } catch {
    elements = undefined;
  }
  const result = drawingElementsSchema.safeParse(elements);
  if (!result.success || !DRAWING_ID.test(attributes['data-drawing-id'] ?? '')) {
    const issue = result.error?.issues[0];
    const detail = issue ? ` (${[...issue.path, issue.message].join(': ')})` : '';
    throw new AppError(400, 'INVALID_DRAWING', `The document contains a drawing that cannot be read${detail}.`);
  }
}

/** Keeps only the attributes that belong to each kind of block. */
function transformBlock(tagName: string, attributes: sanitize.Attributes): sanitize.Tag {
  if (attributes['data-type'] === DRAWING_BLOCK_TYPE) {
    assertValidDrawing(attributes);
    return { tagName, attribs: attributes };
  }
  const { 'data-drawing': _drawing, 'data-drawing-id': _drawingId, ...otherAttributes } = attributes;
  return { tagName, attribs: otherAttributes };
}

/**
 * Images are only accepted as embedded data URIs of image types: pictures from imported .docx files
 * and drawings included before they became editable blocks (SVG). Remote URLs are rejected (no tracking pixels, no
 * broken links in exports), and SVG inside <img> cannot execute scripts.
 */
const EMBEDDED_IMAGE_SOURCE = /^data:image\/(png|jpeg|gif|webp|svg\+xml)[;,]/i;

export function isEmbeddedImage(source: unknown): boolean {
  return typeof source === 'string' && EMBEDDED_IMAGE_SOURCE.test(source);
}

/** Letters, digits, spaces, commas, quotes and hyphens: no url() and no semicolons, so no other CSS fits in. */
const FONT_FAMILY = /^[\w\s,'"-]+$/;

export function isFontFamily(fontFamily: unknown): boolean {
  return typeof fontFamily === 'string' && FONT_FAMILY.test(fontFamily);
}

/**
 * Allowlist that mirrors what the editor can render. Anything else is stripped before storage,
 * because shared documents are rendered in other users' browsers (stored XSS protection).
 */
const SANITIZE_OPTIONS: sanitize.IOptions = {
  allowedTags: [
    'p', 'br', 'h1', 'h2', 'h3',
    'strong', 'em', 'u', 's', 'code', 'pre', 'blockquote', 'hr',
    'ul', 'ol', 'li', 'a', 'img',
    // Block wrapper used by the Mermaid diagram and drawing nodes.
    'div',
    // Inline wrapper carrying the font family chosen in the editor.
    'span',
  ],
  allowedAttributes: {
    a: ['href', 'target', 'rel'],
    div: ['data-type', 'data-source', 'data-drawing-id', 'data-drawing'],
    // data-drawing-id marks pictures of drawings included before drawings became editable blocks.
    img: ['src', 'alt', 'title', 'data-drawing-id'],
    ol: ['start'],
    span: ['style'],
  },
  // The code block's language (TipTap and Markdown importers both use class="language-…").
  allowedClasses: {
    code: ['language-*'],
  },
  // Only font names are allowed in styles, so they cannot load resources or change the page.
  allowedStyles: {
    span: { 'font-family': [FONT_FAMILY] },
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: { img: ['data'] },
  transformTags: {
    div: transformBlock,
    // Normalize equivalent tags produced by importers (e.g. .docx) to what the editor uses.
    b: 'strong',
    i: 'em',
    // Markdown's ~~strikethrough~~ is rendered as <del>.
    del: 's',
    strike: 's',
    h4: 'h3',
    h5: 'h3',
    h6: 'h3',
    a: sanitize.simpleTransform('a', { rel: 'noopener noreferrer nofollow', target: '_blank' }),
  },
  // Drop images whose source is missing (removed by the scheme check) or not an embedded image type.
  exclusiveFilter: (frame) => frame.tag === 'img' && !isEmbeddedImage(frame.attribs.src),
};

export function sanitizeDocumentHtml(html: string): string {
  return sanitize(html, SANITIZE_OPTIONS).trim();
}
