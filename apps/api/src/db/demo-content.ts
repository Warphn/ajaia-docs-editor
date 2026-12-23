import type { CanvasSceneRecord } from './schema.js';

/**
 * Documents shown to demo visitors. HTML must only use markup the editor supports;
 * a unit test checks it survives sanitization unchanged.
 */

const escapeAttribute = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const mermaidBlock = (source: string) => `<div data-type="mermaid" data-source="${escapeAttribute(source)}"></div>`;

export const WELCOME_DOCUMENT_HTML = [
  '<h1>Welcome to Dofa</h1>',
  '<p><strong>Docs, done faster.</strong> Write the document, sketch the idea next to it, and share both with your team.</p>',
  '<h2>Try it in two minutes</h2>',
  '<ol>',
  '<li><p>Edit this page. It saves by itself; the status is next to the title.</p></li>',
  '<li><p>Click <strong>Draw</strong> and sketch in the space around the page.</p></li>',
  '<li><p>Drag a drawing onto the page to include it in the document.</p></li>',
  '<li><p>Open <strong>Share</strong> to see who has access: Bob can edit this document.</p></li>',
  '<li><p>Export the result to PDF or Markdown.</p></li>',
  '</ol>',
  '<h2>Diagrams are text</h2>',
  '<p>Diagrams are written in Mermaid, so they stay easy to change:</p>',
  mermaidBlock('flowchart LR\n  Draft --> Review\n  Review -->|changes| Draft\n  Review -->|approved| Ship'),
  '<h2>Where to go next</h2>',
  '<ul>',
  '<li><p>Read <em>RFC: Idempotent payment webhooks</em> under <strong>Shared with me</strong> (view only).</p></li>',
  '<li><p>Switch to the <strong>Mobile app</strong> team, where every member can edit.</p></li>',
  '<li><p>Start a document from a template or import a Word or Markdown file.</p></li>',
  '</ul>',
].join('');

export const RFC_DOCUMENT_HTML = [
  '<h1>RFC: Idempotent payment webhooks</h1>',
  '<p><strong>Author:</strong> Bob Chen · <strong>Reviewers:</strong> Alice Martins · <strong>Status:</strong> In review</p>',
  '<h2>Context</h2>',
  '<p>The payment provider retries a webhook until it gets a <code>2xx</code>. A slow response makes it send the same event twice, and we <strong>process it twice</strong>.</p>',
  '<h2>Proposal</h2>',
  '<p>Store each event id under a unique constraint, in the same transaction as its effect.</p>',
  mermaidBlock(
    'sequenceDiagram\n  Provider->>API: event evt_42\n  API->>Database: insert event id\n  API-->>Provider: 200 OK\n  Provider->>API: evt_42 again\n  API-->>Provider: 200 OK (skipped)',
  ),
  '<pre><code class="language-sql">INSERT INTO webhook_events (id)\nVALUES ($1)\nON CONFLICT (id) DO NOTHING;</code></pre>',
  '<h2>Alternatives considered</h2>',
  '<ul>',
  '<li><p><strong>In-memory cache:</strong> lost on every deploy and not shared between instances.</p></li>',
  '<li><p><strong>Distributed lock:</strong> one more service to run for the same guarantee.</p></li>',
  '</ul>',
  '<h2>Open questions</h2>',
  '<blockquote><p>How long do we keep event ids? The provider retries for three days.</p></blockquote>',
].join('');

const INK = '#1e1e1e';
const HAND_DRAWN_FONT = 1;
const LINE_HEIGHT = 1.25;

interface ElementGeometry {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Fields every Excalidraw element needs; the seed is fixed so the sketch looks the same on every load. */
function baseElement(type: string, geometry: ElementGeometry) {
  return {
    ...geometry,
    type,
    angle: 0,
    strokeColor: INK,
    backgroundColor: 'transparent',
    fillStyle: 'solid',
    strokeWidth: 2,
    strokeStyle: 'solid',
    roughness: 1,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: null,
    seed: 1,
    version: 1,
    versionNonce: 1,
    isDeleted: false,
    boundElements: null,
    updated: 1,
    link: null,
    locked: false,
  };
}

function textElement(geometry: ElementGeometry, text: string, fontSize: number, containerId: string | null = null) {
  return {
    ...baseElement('text', geometry),
    text,
    originalText: text,
    fontSize,
    fontFamily: HAND_DRAWN_FONT,
    lineHeight: LINE_HEIGHT,
    textAlign: containerId ? 'center' : 'left',
    verticalAlign: containerId ? 'middle' : 'top',
    containerId,
    autoResize: true,
  };
}

function stickyNote(geometry: ElementGeometry, text: string, backgroundColor: string) {
  const textId = `${geometry.id}-text`;
  const fontSize = 18;
  const textHeight = text.split('\n').length * fontSize * LINE_HEIGHT;
  return [
    {
      ...baseElement('rectangle', geometry),
      backgroundColor,
      roundness: { type: 3 },
      boundElements: [{ id: textId, type: 'text' }],
    },
    textElement(
      {
        id: textId,
        x: geometry.x + 10,
        y: geometry.y + (geometry.height - textHeight) / 2,
        width: geometry.width - 20,
        height: textHeight,
      },
      text,
      fontSize,
      geometry.id,
    ),
  ];
}

function arrow(geometry: ElementGeometry) {
  return {
    ...baseElement('arrow', geometry),
    points: [
      [0, 0],
      [geometry.width, geometry.height],
    ],
    lastCommittedPoint: null,
    startBinding: null,
    endBinding: null,
    startArrowhead: null,
    endArrowhead: 'arrow',
    elbowed: false,
  };
}

/** The page is about 794 units wide starting at x = 0, so the sketch sits in the space on its right. */
export const WELCOME_CANVAS_SCENE: CanvasSceneRecord = {
  elements: [
    textElement({ id: 'sketch-title', x: 840, y: 40, width: 200, height: 30 }, 'Sketch it here', 24),
    ...stickyNote({ id: 'note-idea', x: 840, y: 95, width: 190, height: 80 }, 'Rough idea', '#ffec99'),
    arrow({ id: 'arrow-idea-sketch', x: 935, y: 185, width: 0, height: 45 }),
    ...stickyNote({ id: 'note-sketch', x: 840, y: 240, width: 190, height: 80 }, 'Quick sketch', '#a5d8ff'),
    arrow({ id: 'arrow-sketch-document', x: 935, y: 330, width: 0, height: 45 }),
    ...stickyNote({ id: 'note-document', x: 840, y: 385, width: 190, height: 80 }, 'Drag it onto\nthe page', '#b2f2bb'),
  ],
  files: {},
  pagePosition: { x: 0, y: 0 },
};
