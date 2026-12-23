import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { DEMO_PASSWORD } from '../src/db/seed.js';
import { documents } from '../src/db/schema.js';
import { SESSION_COOKIE_NAME } from '../src/lib/authentication.js';
import { MAX_CANVAS_BODY_BYTES } from '../src/modules/canvas/canvas.schemas.js';
import { createTestApp, type TestContext } from './test-app.js';

// Example with every element type, also read by the web app's tests.
const EXAMPLE_ELEMENTS = JSON.parse(
  readFileSync(new URL('../../../fixtures/drawing-elements.json', import.meta.url), 'utf8'),
) as Record<string, unknown>[];
const SCENE = { version: 2, elements: EXAMPLE_ELEMENTS, pagePosition: { x: 40, y: 0 } };
const LEGACY_SCENE = {
  elements: [{ id: 'shape-1', type: 'rectangle', x: -300, y: 40, width: 120, height: 80 }],
  files: {},
  pagePosition: { x: 40, y: 0 },
};

describe('document canvas', () => {
  let context: TestContext;
  const cookies: Record<string, string> = {};
  let documentId: string;

  async function signIn(email: string) {
    const response = await context.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email, password: DEMO_PASSWORD },
    });
    return `${SESSION_COOKIE_NAME}=${response.cookies[0]!.value}`;
  }

  function canvasRequest(cookie: string, method: 'GET' | 'PUT', payload?: object | string) {
    return context.app.inject({
      method,
      url: `/api/documents/${documentId}/canvas`,
      headers: { cookie, 'content-type': 'application/json' },
      ...(payload !== undefined && { payload }),
    });
  }

  /** Saves on top of whatever is stored, as a client that has just loaded the canvas would. */
  async function saveCanvas(cookie: string, scene: object) {
    const { revision } = (await canvasRequest(cookies.alice!, 'GET')).json() as { revision: string | null };
    return canvasRequest(cookie, 'PUT', { ...scene, baseRevision: revision });
  }

  beforeAll(async () => {
    context = await createTestApp();
    cookies.alice = await signIn('alice@example.com');
    cookies.bob = await signIn('bob@example.com');
    cookies.carol = await signIn('carol@example.com');

    const created = await context.app.inject({
      method: 'POST',
      url: '/api/documents',
      headers: { cookie: cookies.alice },
      payload: { title: 'Canvas doc' },
    });
    documentId = created.json().id;
    await context.app.inject({
      method: 'POST',
      url: `/api/documents/${documentId}/shares`,
      headers: { cookie: cookies.alice },
      payload: { email: 'bob@example.com', role: 'viewer' },
    });
  });

  afterAll(async () => {
    await context.close();
  });

  it('returns null before anything is drawn', async () => {
    const response = await canvasRequest(cookies.alice!, 'GET');

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ scene: null, revision: null });
  });

  it('saves the scene for the owner and returns it on the next load', async () => {
    const saveResponse = await saveCanvas(cookies.alice!, SCENE);
    expect(saveResponse.statusCode).toBe(200);

    const loadResponse = await canvasRequest(cookies.alice!, 'GET');
    expect(loadResponse.json().scene).toEqual(SCENE);
  });

  it('refuses a save based on a scene someone else has replaced since', async () => {
    const { revision } = (await canvasRequest(cookies.alice!, 'GET')).json();
    const newerScene = { ...SCENE, pagePosition: { x: 80, y: 0 } };
    const firstSave = await canvasRequest(cookies.alice!, 'PUT', { ...newerScene, baseRevision: revision });
    expect(firstSave.statusCode).toBe(200);

    const staleSave = await canvasRequest(cookies.alice!, 'PUT', { ...SCENE, elements: [], baseRevision: revision });
    expect(staleSave.statusCode).toBe(409);
    expect(staleSave.json().error).toBe('CONFLICT');
    expect((await canvasRequest(cookies.alice!, 'GET')).json().scene).toEqual(newerScene);

    // The answer to a save carries the revision the next one builds on.
    const nextSave = await canvasRequest(cookies.alice!, 'PUT', { ...SCENE, baseRevision: firstSave.json().revision });
    expect(nextSave.statusCode).toBe(200);
  });

  it('requires the revision a save is based on', async () => {
    expect((await canvasRequest(cookies.alice!, 'PUT', SCENE)).statusCode).toBe(400);
  });

  it('lets a viewer see the canvas but not change it', async () => {
    expect((await canvasRequest(cookies.bob!, 'GET')).json().scene).toEqual(SCENE);

    const saveResponse = await saveCanvas(cookies.bob!, { ...SCENE, elements: [] });
    expect(saveResponse.statusCode).toBe(403);
  });

  it('hides the canvas from users without access to the document', async () => {
    expect((await canvasRequest(cookies.carol!, 'GET')).statusCode).toBe(404);
    expect((await saveCanvas(cookies.carol!, SCENE)).statusCode).toBe(404);
  });

  it('rejects a scene without a page position with 400', async () => {
    const response = await saveCanvas(cookies.alice!, { version: 2, elements: [] });

    expect(response.statusCode).toBe(400);
    expect(response.json().error).toBe('VALIDATION_ERROR');
  });

  it.each([
    ['an unknown element type', { type: 'iframe' }],
    ['a color outside the palette', { stroke: '#ff0000' }],
    ['a missing position', { x: null }],
    ['an unknown field', { onClick: 'alert(1)' }],
  ])('rejects %s with 400', async (_description, change) => {
    const response = await saveCanvas(cookies.alice!, {
      ...SCENE,
      elements: [{ ...EXAMPLE_ELEMENTS[0], ...change }],
    });

    expect(response.statusCode).toBe(400);
  });

  it('rejects pictures that are not embedded images', async () => {
    const image = EXAMPLE_ELEMENTS.find((element) => element.type === 'image');
    const response = await saveCanvas(cookies.alice!, {
      ...SCENE,
      elements: [{ ...image, source: 'https://tracker.example/pixel.png' }],
    });

    expect(response.statusCode).toBe(400);
  });

  it('still returns a scene saved in the old format, but no longer accepts it', async () => {
    await context.db.update(documents).set({ canvasScene: LEGACY_SCENE }).where(eq(documents.id, documentId));

    expect((await canvasRequest(cookies.alice!, 'GET')).json().scene).toEqual(LEGACY_SCENE);
    expect((await saveCanvas(cookies.alice!, LEGACY_SCENE)).statusCode).toBe(400);
  });

  it.each(['avif', 'bmp', 'x-icon', 'jfif'])('accepts an old picture in %s format', async (format) => {
    const image = EXAMPLE_ELEMENTS.find((element) => element.type === 'image');
    const elements = [{ ...image, source: `data:image/${format};base64,AAAA` }];
    expect((await saveCanvas(cookies.alice!, { ...SCENE, elements })).statusCode).toBe(200);
  });

  it('rejects scenes over the size limit with 413', async () => {
    const hugeText = 'x'.repeat(MAX_CANVAS_BODY_BYTES);
    const response = await saveCanvas(cookies.alice!, {
      ...SCENE,
      elements: [{ ...EXAMPLE_ELEMENTS[0], label: hugeText }],
    });

    expect(response.statusCode).toBe(413);
  });

  it('does not include the canvas in the document payload used by autosave', async () => {
    const response = await context.app.inject({
      method: 'GET',
      url: `/api/documents/${documentId}`,
      headers: { cookie: cookies.alice! },
    });

    expect(response.json()).not.toHaveProperty('canvasScene');
  });
});
