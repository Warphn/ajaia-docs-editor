import type { DrawingColor } from '../drawing/model/types';

export const DEMO_PASSWORD = 'demo1234';

export interface DemoAccount {
  name: string;
  email: string;
  hint: string;
  color: DrawingColor;
}

export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  { name: 'Alice Martins', email: 'alice@example.com', hint: 'Owns the welcome document', color: 'blue' },
  { name: 'Bob Chen', email: 'bob@example.com', hint: 'Can edit it too, and wrote an RFC', color: 'yellow' },
  { name: 'Carol Silva', email: 'carol@example.com', hint: 'Only has documents from teams', color: 'green' },
];
