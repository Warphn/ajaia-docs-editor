import type { CanvasScene } from '../modules/canvas/canvas.schemas.js';
import type { DrawingElement } from '../modules/canvas/drawing.schemas.js';

/**
 * Documents shown to demo visitors. HTML must only use markup the editor supports;
 * a unit test checks it survives sanitization unchanged.
 */

const escapeAttribute = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const mermaidBlock = (source: string) => `<div data-type="mermaid" data-source="${escapeAttribute(source)}"></div>`;

const drawingBlock = (drawingId: string, elements: readonly DrawingElement[]) =>
  `<div data-type="drawing" data-drawing-id="${drawingId}" data-drawing="${escapeAttribute(JSON.stringify(elements))}"></div>`;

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

type Fill = 'none' | 'yellow' | 'blue' | 'green' | 'orange';

function stickyNote(id: string, box: Box, label: string, fill: Fill, seed: number) {
  return { ...baseElement(id, box, seed), type: 'rectangle' as const, fill, label, fontSize: 18 };
}

function figure(
  id: string,
  type: 'person' | 'service' | 'queue' | 'database' | 'bucket',
  box: Box,
  label: string,
  fill: Fill,
  seed: number,
) {
  return { ...baseElement(id, box, seed), type, fill, label, fontSize: 18 };
}

/** A width close to the real one: the browser measures the text again as soon as someone edits it. */
function heading(id: string, position: { x: number; y: number }, text: string, seed: number) {
  const fontSize = 24;
  const box = { ...position, width: text.length * fontSize * 0.55, height: fontSize * 1.25 };
  return { ...baseElement(id, box, seed), type: 'text' as const, text, fontSize };
}

/** From one shape to the next, straight, already leaving the gap the editor keeps from each outline. */
function straightArrow(id: string, box: Box, startId: string, endId: string, seed: number) {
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
    heading('sketch-title', { x: 840, y: 40 }, 'Sketch it here', 101),
    stickyNote('note-idea', { x: 840, y: 95, width: 190, height: 80 }, 'Rough idea', 'yellow', 102),
    straightArrow('arrow-idea-sketch', { x: 935, y: 181, width: 0, height: 53 }, 'note-idea', 'note-sketch', 103),
    stickyNote('note-sketch', { x: 840, y: 240, width: 190, height: 80 }, 'Quick sketch', 'blue', 104),
    straightArrow('arrow-sketch-document', { x: 935, y: 326, width: 0, height: 53 }, 'note-sketch', 'note-document', 105),
    stickyNote('note-document', { x: 840, y: 385, width: 190, height: 80 }, 'Drag it onto\nthe page', 'green', 106),
  ],
  pagePosition: { x: 0, y: 0 },
};

/** The path of an order, as wide as the text of the page. */
const CHECKOUT_DRAWING = [
  figure('customer', 'person', { x: 0, y: 0, width: 80, height: 104 }, 'Buyer', 'none', 201),
  straightArrow('customer-checkout', { x: 86, y: 60, width: 32, height: 0 }, 'customer', 'checkout', 202),
  figure('checkout', 'service', { x: 124, y: 14, width: 144, height: 92 }, 'Checkout', 'blue', 203),
  straightArrow('checkout-orders', { x: 274, y: 60, width: 32, height: 0 }, 'checkout', 'orders', 204),
  figure('orders', 'queue', { x: 312, y: 22, width: 116, height: 76 }, 'orders', 'yellow', 205),
  straightArrow('orders-payments', { x: 434, y: 60, width: 32, height: 0 }, 'orders', 'payments', 206),
  figure('payments', 'database', { x: 472, y: 8, width: 114, height: 104 }, 'Payments', 'green', 207),
];

export const ARCHITECTURE_DOCUMENT_HTML = [
  '<h1>Checkout architecture</h1>',
  '<p>How an order travels from the buyer to the payment provider, and what happens when a part of the way is down.</p>',
  drawingBlock('checkout-path', CHECKOUT_DRAWING),
  '<h2>Rules</h2>',
  '<ul>',
  '<li><p><strong>Checkout never calls the provider.</strong> It stores the order and answers in under 200 ms.</p></li>',
  '<li><p><strong>One order, one message.</strong> Both are written in the same transaction.</p></li>',
  '<li><p><strong>Workers can stop at any time.</strong> A message that was not confirmed is delivered again.</p></li>',
  '</ul>',
  '<h2>When something fails</h2>',
  '<ol>',
  '<li><p>Provider down: orders wait in the queue, and buyers see “payment pending”.</p></li>',
  '<li><p>Worker down: another one takes its messages after 30 seconds.</p></li>',
  '<li><p>Database down: checkout stops. This is the one we cannot hide.</p></li>',
  '</ol>',
].join('');

/** What the team is still discussing stays outside of the page. */
export const ARCHITECTURE_CANVAS_SCENE: CanvasScene = {
  version: 2,
  elements: [
    heading('next-title', { x: 850, y: 40 }, 'Next quarter', 211),
    figure('receipts', 'service', { x: 870, y: 95, width: 150, height: 92 }, 'Receipts', 'orange', 212),
    straightArrow('receipts-files', { x: 945, y: 193, width: 0, height: 50 }, 'receipts', 'files', 213),
    figure('files', 'bucket', { x: 885, y: 249, width: 120, height: 104 }, 'PDFs', 'yellow', 214),
    stickyNote('question', { x: 850, y: 393, width: 190, height: 90 }, 'Do we keep them\nfor 5 years?', 'none', 215),
  ],
  pagePosition: { x: 0, y: 0 },
};

export const POSTMORTEM_DOCUMENT_HTML = [
  '<h1>Postmortem: order emails sent twice</h1>',
  '<p><strong>Severity:</strong> 3 · <strong>Duration:</strong> 47 minutes · <strong>Owner:</strong> Alice Martins</p>',
  '<h2>Summary</h2>',
  '<p>After a deploy, 1,204 buyers received the same confirmation email two or three times. Nobody was charged twice.</p>',
  '<h2>Timeline</h2>',
  '<ul>',
  '<li><p><strong>14:02</strong> New worker version goes live.</p></li>',
  '<li><p><strong>14:10</strong> Support reports the first repeated email.</p></li>',
  '<li><p><strong>14:31</strong> We see messages coming back to the queue.</p></li>',
  '<li><p><strong>14:49</strong> Previous version restored.</p></li>',
  '</ul>',
  '<h2>Root cause</h2>',
  '<p>The worker confirmed a message only after the email provider answered. The answer now took longer than the time a message stays reserved, so another worker sent it again.</p>',
  '<pre><code class="language-ts">await sendEmail(order);\nawait queue.confirm(message); // 40 s later, the message was not ours anymore</code></pre>',
  '<h2>What changes</h2>',
  '<ol>',
  '<li><p>Record each email before sending it, with a unique key per order.</p></li>',
  '<li><p>Alert when a message is delivered more than twice.</p></li>',
  '</ol>',
].join('');

export const RELEASE_CHECKLIST_HTML = [
  '<h1>Release checklist</h1>',
  '<p>Shared with everyone in the <strong>Mobile app</strong> team. Version 4.2 goes out on Thursday.</p>',
  mermaidBlock('flowchart LR\n  Freeze --> Test[Smoke tests]\n  Test --> Stores\n  Stores --> Rollout[10% rollout]'),
  '<h2>Before</h2>',
  '<ul>',
  '<li><p>Freeze the release branch</p></li>',
  '<li><p>Run the smoke tests on the oldest phone we support</p></li>',
  '<li><p>Update the store notes</p></li>',
  '</ul>',
  '<h2>After</h2>',
  '<ul>',
  '<li><p>Watch crashes for one hour at 10%</p></li>',
  '<li><p>Open to everyone the next morning</p></li>',
  '</ul>',
].join('');

export const ON_CALL_HANDBOOK_HTML = [
  '<h1>On-call handbook</h1>',
  '<p>Shared with everyone in the <strong>Platform</strong> team. Read it before your first week, not during the first alert.</p>',
  '<h2>When the phone rings</h2>',
  '<ol>',
  '<li><p>Acknowledge the alert</p></li>',
  '<li><p>Check the dashboards: is anyone affected right now?</p></li>',
  '<li><p>If a deploy is less than an hour old, undo it first and ask later</p></li>',
  '<li><p>Write the incident note while you still remember</p></li>',
  '</ol>',
  '<h2>Useful commands</h2>',
  '<pre><code class="language-bash">deploy list --last 5\ndeploy undo checkout\nqueue depth orders</code></pre>',
  '<blockquote><p>Calling a colleague at night is fine. Guessing alone is not.</p></blockquote>',
].join('');
