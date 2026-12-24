import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEMO_PASSWORD } from '../src/db/seed.js';
import { SESSION_COOKIE_NAME } from '../src/lib/authentication.js';
import { createTestApp, type TestContext } from './test-app.js';

describe('document preview', () => {
  let context: TestContext;
  let welcomeDocumentId: string;

  async function signIn(email: string): Promise<string> {
    const response = await context.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email, password: DEMO_PASSWORD },
    });
    return `${SESSION_COOKIE_NAME}=${response.cookies[0]!.value}`;
  }

  const getPreview = (cookie: string) =>
    context.app.inject({ method: 'GET', url: `/api/documents/${welcomeDocumentId}/preview`, headers: { cookie } });

  beforeAll(async () => {
    context = await createTestApp();
    const cookie = await signIn('alice@example.com');
    const list = await context.app.inject({ method: 'GET', url: '/api/documents', headers: { cookie } });
    welcomeDocumentId = list.json().owned.find(({ title }: { title: string }) => title === 'Welcome to Dofa').id;
  });

  afterAll(async () => {
    await context.close();
  });

  it('returns the start of the text and the drawings next to the page', async () => {
    const response = await getPreview(await signIn('alice@example.com'));
    expect(response.statusCode).toBe(200);
    expect(response.json().contentHtml).toContain('Try it in two minutes');
    expect(response.json().canvasElements.length).toBeGreaterThan(0);
  });

  it('is available to someone the document is shared with', async () => {
    expect((await getPreview(await signIn('bob@example.com'))).statusCode).toBe(200);
  });

  it('returns 404 to someone without access', async () => {
    expect((await getPreview(await signIn('carol@example.com'))).statusCode).toBe(404);
  });

  it('returns 401 without a session', async () => {
    expect((await getPreview('')).statusCode).toBe(401);
  });
});
