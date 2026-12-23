import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { documents, documentShares, teams, users } from '../src/db/schema.js';
import { seedDemoData } from '../src/db/seed.js';
import { createTestApp, type TestContext } from './test-app.js';

describe('demo seed', () => {
  let context: TestContext;

  beforeAll(async () => {
    context = await createTestApp();
  });

  afterAll(async () => {
    await context.close();
  });

  async function countRows() {
    return Promise.all([users, documents, documentShares, teams].map((table) => context.db.$count(table)));
  }

  it('creates nothing new when it runs again on the next startup', async () => {
    const countsAfterFirstSeed = await countRows();
    await seedDemoData(context.db);

    expect(await countRows()).toEqual(countsAfterFirstSeed);
  });

  it('gives Alice one owned document with a drawing and one she can only read', async () => {
    const login = await context.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'alice@example.com', password: 'demo1234' },
    });
    const cookie = String(login.headers['set-cookie']).split(';')[0]!;
    const list = await context.app.inject({ method: 'GET', url: '/api/documents', headers: { cookie } });
    const { owned, sharedWithMe } = list.json();
    const welcomeDocument = owned.find((item: { title: string }) => item.title === 'Welcome to Dofa');
    const canvas = await context.app.inject({
      method: 'GET',
      url: `/api/documents/${welcomeDocument.id}/canvas`,
      headers: { cookie },
    });

    expect(canvas.json().scene.elements.length).toBeGreaterThan(0);
    expect(sharedWithMe).toContainEqual(expect.objectContaining({ title: 'RFC: Idempotent payment webhooks', access: 'viewer' }));
  });
});
