import type { Row, RowKind } from './sheet-flow';

const paragraph = (id: string, lines: readonly string[]): Row[] =>
  lines.map((text, lineIndex) => {
    const kind: RowKind = lineIndex === lines.length - 1 ? 'last-line' : 'line';
    return { id: `${id}-${lineIndex}`, kind, text };
  });

const BEFORE: readonly Row[] = [
  { id: 'title', kind: 'title', text: 'RFC: Checkout queue' },
  ...paragraph('summary', [
    'Checkout waits for the payment provider. When the provider is slow, so is',
    'every customer. A queue between them lets an order be accepted at once.',
  ]),
  { id: 'context', kind: 'heading', text: 'Context' },
];
/** The paragraph that grows and shrinks. */
const CONTEXT_LINES = [
  'On an ordinary day the provider answers in 300 milliseconds. During the last',
  'sale it took eleven seconds, and one customer in five gave up before the end.',
  'Some of them had already been charged, so support had to refund them by hand.',
  'We raised the timeout, which kept more connections open and slowed down the',
  'pages that have nothing to do with payments.',
  'A second provider would help with outages but not with slow answers, and it',
  'would double the work of reconciling what was charged with what was ordered.',
  'Asking customers to retry is worse: a retry can charge the same order twice.',
  'The order itself is safe in our database long before the provider answers, so',
  'there is no reason to make the customer wait for both.',
] as const;
const AFTER: readonly Row[] = [
  { id: 'proposal', kind: 'heading', text: 'Proposal' },
  ...paragraph('proposal-text', [
    'Checkout writes the order and a message in the same transaction. A worker',
    'reads the messages and charges them, one at a time for each customer.',
    'The page shows “payment pending” until the worker is done, usually within a',
    'couple of seconds.',
  ]),
  {
    id: 'table',
    kind: 'code',
    text: [
      'CREATE TABLE order_messages (',
      '  id         uuid PRIMARY KEY,',
      '  order_id   uuid NOT NULL REFERENCES orders (id),',
      '  attempts   integer NOT NULL DEFAULT 0,',
      '  run_after  timestamptz NOT NULL DEFAULT now()',
      ');',
    ].join('\n'),
  },
  { id: 'failures', kind: 'heading', text: 'When a charge fails' },
  ...paragraph('failures-text', [
    'The message goes back to the queue with a longer wait each time: one second,',
    'then ten, then a minute. After five attempts the order is marked as failed and',
    'the customer gets an email with a link to pay again.',
  ]),
  { id: 'rollout', kind: 'heading', text: 'Rollout' },
  ...paragraph('rollout-text', [
    'Behind a flag, starting with 5% of the orders. We compare failed payments and',
    'support tickets for a week before going further.',
  ]),
  { id: 'questions', kind: 'heading', text: 'Open questions' },
  ...paragraph('questions-text', [
    'Do we tell the customer the order is confirmed before the charge goes through?',
    'Finance needs an answer before the end of the quarter.',
  ]),
  { id: 'alternatives', kind: 'heading', text: 'Alternatives considered' },
  ...paragraph('alternatives-text', [
    'A managed queue would save us the table and the worker, but it cannot share a',
    'transaction with the order: one of them could be written without the other.',
    'Our volume fits in Postgres by a wide margin. If it grows ten times, moving to',
    'a managed queue changes the worker and nothing else.',
  ]),
];

export const MIN_CONTEXT_LINES = 2;
export const MAX_CONTEXT_LINES = CONTEXT_LINES.length;

export function sheetRows(contextLineCount: number): Row[] {
  return [...BEFORE, ...paragraph('context-text', CONTEXT_LINES.slice(0, contextLineCount)), ...AFTER];
}
