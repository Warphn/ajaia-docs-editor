import type { CanvasScene } from '../modules/canvas/canvas.schemas.js';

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
  '<li><p>Pick a tool at the top, or a figure from the library, and sketch in the space around the page.</p></li>',
  '<li><p>Drag the sketch onto the page. Double-click it there to keep editing.</p></li>',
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

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The seed is fixed per element so the sketch looks the same on every load. */
function baseElement(id: string, box: Box, seed: number) {
  return {
    id,
    ...box,
    angle: 0,
    stroke: 'ink' as const,
    fill: 'none' as const,
    strokeWidth: 2,
    dashed: false,
    seed,
  };
}

function stickyNote(id: string, box: Box, label: string, fill: 'yellow' | 'blue' | 'green', seed: number) {
  return { ...baseElement(id, box, seed), type: 'rectangle' as const, fill, label, fontSize: 18 };
}

/** Straight down from one note to the next, already leaving the gap the editor keeps from each outline. */
function downwardArrow(id: string, box: Box, startId: string, endId: string, seed: number) {
  return {
    ...baseElement(id, box, seed),
    type: 'arrow' as const,
    points: [
      [0, 0],
      [box.width, box.height],
    ] satisfies [number, number][],
    startId,
    endId,
  };
}

/** The page is about 794 units wide starting at x = 0, so the sketch sits in the space on its right. */
export const WELCOME_CANVAS_SCENE: CanvasScene = {
  version: 2,
  elements: [
    {
      ...baseElement('sketch-title', { x: 840, y: 40, width: 184.8, height: 30 }, 101),
      type: 'text',
      text: 'Sketch it here',
      fontSize: 24,
    },
    stickyNote('note-idea', { x: 840, y: 95, width: 190, height: 80 }, 'Rough idea', 'yellow', 102),
    downwardArrow('arrow-idea-sketch', { x: 935, y: 181, width: 0, height: 53 }, 'note-idea', 'note-sketch', 103),
    stickyNote('note-sketch', { x: 840, y: 240, width: 190, height: 80 }, 'Quick sketch', 'blue', 104),
    downwardArrow('arrow-sketch-document', { x: 935, y: 326, width: 0, height: 53 }, 'note-sketch', 'note-document', 105),
    stickyNote('note-document', { x: 840, y: 385, width: 190, height: 80 }, 'Drag it onto\nthe page', 'green', 106),
  ],
  pagePosition: { x: 0, y: 0 },
};
