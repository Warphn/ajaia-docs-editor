import { readFileSync } from 'node:fs';
import { eq } from 'drizzle-orm';
import WebSocket from 'ws';
import * as Y from 'yjs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { documents } from '../src/db/schema.js';
import { createLiveState, livePartsOf } from '../src/modules/collaboration/live-document.js';
import { createTestApp, type TestContext } from './test-app.js';
import { listen, openLive, signIn, waitUntil, type LiveClient } from './live-client.js';

const EXAMPLE_ELEMENTS = JSON.parse(
  readFileSync(new URL('../../../fixtures/drawing-elements.json', import.meta.url), 'utf8'),
) as { id: string }[];
const [SHAPE] = EXAMPLE_ELEMENTS;

function copyOf(liveDocument: Y.Doc): Y.Doc {
  const copy = new Y.Doc();
  Y.applyUpdate(copy, Y.encodeStateAsUpdate(liveDocument));
  return copy;
}

describe('live editing', () => {
  let context: TestContext;
  let url: string;
  const cookies: Record<string, string> = {};
  let documentId: string;
  let clients: LiveClient[] = [];

  const request = (user: string, method: 'GET' | 'POST' | 'DELETE', path: string, payload?: object) =>
    context.app.inject({ method, url: path, headers: { cookie: cookies[user] }, ...(payload && { payload }) });
  const share = (role: 'viewer' | 'editor') =>
    request('alice', 'POST', `/api/documents/${documentId}/shares`, { email: 'bob@example.com', role });
  const bobId = async () =>
    (await request('alice', 'GET', `/api/documents/${documentId}/shares`)).json().shares[0].user.id as string;
  const loadStored = async () =>
    (await context.db.select().from(documents).where(eq(documents.id, documentId)))[0]!;

  async function open(user: string, liveDocument?: Y.Doc) {
    const client = openLive(url, documentId, cookies[user] ?? null, liveDocument);
    clients.push(client);
    await client.whenReady();
    return client;
  }

  beforeAll(async () => {
    context = await createTestApp();
    url = await listen(context);
    for (const user of ['alice', 'bob', 'carol']) {
      cookies[user] = await signIn(context, `${user}@example.com`);
    }
  });

  beforeEach(async () => {
    const created = await request('alice', 'POST', '/api/documents', { title: 'Live doc' });
    documentId = created.json().id;
  });

  afterEach(() => {
    clients.forEach((client) => client.close());
    clients = [];
  });

  afterAll(() => context.close());

  it('shows what one person types to the other and keeps both when they type at once', async () => {
    await share('editor');
    const [alice, bob] = await Promise.all([open('alice'), open('bob')]);

    alice.addParagraph('From Alice');
    bob.addParagraph('From Bob');

    await waitUntil(() => alice.text().includes('From Bob') && bob.text().includes('From Alice'), 'both see both');
    expect(alice.text()).toBe(bob.text());
  });

  it('stores a readable copy of title, text and drawings after a pause', async () => {
    const alice = await open('alice');
    alice.addParagraph('Hello <b>');
    alice.details.set('title', '  Renamed  ');
    alice.details.set('pagePosition', { x: 40, y: 8 });
    alice.canvas.set(SHAPE!.id, { element: SHAPE, order: 0 } as never);

    await waitUntil(async () => (await loadStored()).title === 'Renamed', 'the document is stored');
    const stored = await loadStored();
    expect(stored.contentHtml).toBe('<p></p><p>Hello &lt;b&gt;</p>');
    expect(stored.canvasScene).toEqual({ version: 2, elements: [SHAPE], pagePosition: { x: 40, y: 8 } });
  });

  it('keeps the last title while someone has it empty', async () => {
    const alice = await open('alice');
    alice.details.set('title', ' ');
    alice.addParagraph('Text');

    await waitUntil(async () => (await loadStored()).contentHtml.includes('Text'), 'the document is stored');
    expect((await loadStored()).title).toBe('Live doc');
  });

  it('opens with the last title when someone left it empty', async () => {
    const liveDocument = new Y.Doc();
    Y.applyUpdate(liveDocument, createLiveState({ title: 'Live doc', contentHtml: '<p>Text</p>', canvasScene: null }));
    livePartsOf(liveDocument).details.set('title', '');
    const collabState = Y.encodeStateAsUpdate(liveDocument);
    await context.db.update(documents).set({ collabState }).where(eq(documents.id, documentId));

    expect((await open('alice')).details.get('title')).toBe('Live doc');
  });

  it('opens again with everything after the last person left', async () => {
    const firstVisit = await open('alice');
    firstVisit.addParagraph('Written earlier');
    await firstVisit.whenSaved();
    firstVisit.close();
    await waitUntil(async () => (await loadStored()).contentHtml.includes('earlier'), 'the document is stored');

    const secondVisit = await open('alice');
    expect(secondVisit.text()).toContain('Written earlier');
  });

  it('merges what was written offline when the connection returns', async () => {
    await share('editor');
    const [alice, bob] = await Promise.all([open('alice'), open('bob')]);
    alice.connection.disconnect();
    await waitUntil(() => alice.connection.status === 'disconnected', 'Alice is offline');
    alice.addParagraph('Offline');
    bob.addParagraph('Online');

    await alice.connection.connect();
    await waitUntil(() => bob.text().includes('Offline') && alice.text().includes('Online'), 'both have both');
  });

  it('does not duplicate the text when a tab left open returns after a restart', async () => {
    await context.db.update(documents).set({ contentHtml: '<p>Only once</p>' }).where(eq(documents.id, documentId));
    const alice = await open('alice');
    const keptInTheTab = alice.liveDocument;
    alice.close();
    await waitUntil(async () => (await loadStored()).collabState !== null, 'the live version is stored');

    // The server forgot the document (nobody has it open); the tab still has its own copy.
    const returned = openLive(url, documentId, cookies.alice!, copyOf(keptInTheTab));
    clients.push(returned);
    await returned.whenReady();
    expect(returned.text().match(/Only once/g)).toHaveLength(1);
  });

  it('merges what another server stored instead of replacing it', async () => {
    const alice = await open('alice');
    const otherServerCopy = copyOf(alice.liveDocument);
    otherServerCopy.getMap('details').set('title', 'From the other server');
    await context.db
      .update(documents)
      .set({ collabState: Y.encodeStateAsUpdate(otherServerCopy) })
      .where(eq(documents.id, documentId));

    alice.addParagraph('From this server');
    await waitUntil(async () => (await loadStored()).contentHtml.includes('From this server'), 'it is stored');
    expect((await loadStored()).title).toBe('From the other server');
  });

  it('stores changes that were still waiting when the server stops', async () => {
    const otherContext = await createTestApp({ storeDelayMs: 60_000 });
    try {
      const cookie = await signIn(otherContext, 'alice@example.com');
      const [stored] = await otherContext.db.select().from(documents).where(eq(documents.title, 'Welcome to Dofa'));
      const alice = openLive(await listen(otherContext), stored!.id, cookie);
      clients.push(alice);
      await alice.whenReady();
      alice.addParagraph('Just before the deploy');
      await alice.whenSaved();

      await otherContext.app.close();
      const [afterStop] = await otherContext.db.select().from(documents).where(eq(documents.id, stored!.id));
      expect(afterStop!.contentHtml).toContain('Just before the deploy');
    } finally {
      await otherContext.close();
    }
  });

  it('keeps one copy when two people move the same shape into the document at once', async () => {
    await share('editor');
    const [alice, bob] = await Promise.all([open('alice'), open('bob')]);
    alice.canvas.set(SHAPE!.id, { element: SHAPE, order: 0 } as never);
    await waitUntil(() => bob.canvas.has(SHAPE!.id), 'Bob has the shape');

    for (const [client, drawingId] of [[alice, 'by-alice'], [bob, 'by-bob']] as const) {
      const drawing = new Y.XmlElement('drawing');
      drawing.setAttribute('drawingId', drawingId);
      drawing.setAttribute('elements', [SHAPE] as never);
      client.content.push([drawing]);
      client.canvas.delete(SHAPE!.id);
    }

    const copiesIn = (client: LiveClient) => client.text().match(/<drawing/g)?.length;
    await waitUntil(() => copiesIn(alice) === 2 && copiesIn(bob) === 2, 'both changes are merged');
    await waitUntil(() => copiesIn(alice) === 1 && copiesIn(bob) === 1, 'one copy is left');
    expect(alice.text()).toBe(bob.text());
  });

  it('shows the new title in the list before it is stored', async () => {
    const alice = await open('alice');
    alice.details.set('title', 'Brand new title');
    await alice.whenSaved();
    const { owned } = (await request('alice', 'GET', '/api/documents')).json();
    expect(owned.find(({ id }: { id: string }) => id === documentId).title).toBe('Brand new title');
  });

  it('answers a plain HTTP request with 426', async () => {
    expect((await request('alice', 'GET', '/api/collaboration')).statusCode).toBe(426);
  });

  describe('access', () => {
    it('lets a viewer follow the changes but ignores theirs', async () => {
      await share('viewer');
      const [alice, bob] = await Promise.all([open('alice'), open('bob')]);
      expect(bob.provider.authorizedScope).toBe('readonly');

      bob.addParagraph('Not allowed');
      alice.addParagraph('Allowed');
      await waitUntil(() => bob.text().includes('Allowed'), 'Bob sees the change');
      await waitUntil(async () => (await loadStored()).contentHtml.includes('Allowed'), 'it is stored');
      expect(alice.text()).not.toContain('Not allowed');
      expect((await loadStored()).contentHtml).not.toContain('Not allowed');
    });

    it.each([
      ['someone without access', 'carol', 'not-found'],
      ['someone without a session', 'nobody', 'unauthenticated'],
    ])('refuses %s', async (_who, user, reason) => {
      const client = openLive(url, documentId, cookies[user] ?? null);
      clients.push(client);
      await waitUntil(() => client.refusals.length > 0, 'the connection is refused');
      expect(client.refusals[0]).toBe(reason);
      expect(client.text()).toBe('');
    });

    it('refuses an id that is not a document', async () => {
      const client = openLive(url, 'not-an-id', cookies.alice!);
      clients.push(client);
      await waitUntil(() => client.refusals.length > 0, 'the connection is refused');
      expect(client.refusals[0]).toBe('not-found');
    });

    it('stops accepting changes as soon as an editor becomes a viewer', async () => {
      await share('editor');
      const bob = await open('bob');
      expect(bob.provider.authorizedScope).toBe('read-write');
      await share('viewer');
      await waitUntil(() => bob.provider.authorizedScope === 'readonly', 'Bob reconnects as a viewer');
    });

    it('disconnects someone whose access was removed', async () => {
      await share('editor');
      const bob = await open('bob');
      const bobId = (await request('bob', 'GET', '/api/auth/me')).json().user.id as string;
      await request('alice', 'DELETE', `/api/documents/${documentId}/shares/${bobId}`);
      await waitUntil(() => bob.refusals.includes('not-found'), 'Bob is refused');
    });

    it('applies a change of access without waiting for the connection to close', async () => {
      await share('editor');
      const bob = await open('bob');
      const statuses: string[] = [];
      bob.connection.on('status', ({ status }: { status: string }) => statuses.push(status));
      await request('alice', 'DELETE', `/api/documents/${documentId}/shares/${await bobId()}`);
      await waitUntil(() => bob.refusals.includes('not-found'), 'Bob is refused');
      expect(statuses).toEqual([]);
    });

    it('accepts and sends nothing more after access is removed, even to a browser that ignores it', async () => {
      await share('editor');
      const alice = await open('alice');
      const bob = openLive(url, documentId, cookies.bob!, new Y.Doc(), { ignoresClosing: true });
      clients.push(bob);
      await bob.whenReady();
      await request('alice', 'DELETE', `/api/documents/${documentId}/shares/${await bobId()}`);

      bob.addParagraph('Still writing');
      alice.addParagraph('Private now');
      await waitUntil(async () => (await loadStored()).contentHtml.includes('Private now'), 'it is stored');
      expect(alice.text()).not.toContain('Still writing');
      expect(bob.text()).not.toContain('Private now');
    });

    it('keeps someone in the presence list when only their role changes', async () => {
      await share('viewer');
      const [alice, bob] = await Promise.all([open('alice'), open('bob')]);
      bob.provider.setAwarenessField('cursor', null);
      const isBobListed = () => alice.provider.awareness!.getStates().get(bob.liveDocument.clientID)?.user !== undefined;
      await waitUntil(isBobListed, 'Alice sees Bob');
      await share('editor');
      await waitUntil(() => bob.provider.authorizedScope === 'read-write', 'Bob can edit');
      await waitUntil(isBobListed, 'Alice still sees Bob');
    });

    it('disconnects everyone when the document is deleted', async () => {
      const alice = await open('alice');
      alice.addParagraph('Last words');
      expect((await request('alice', 'DELETE', `/api/documents/${documentId}`)).statusCode).toBe(204);
      await waitUntil(() => alice.refusals.includes('not-found'), 'Alice is refused');
    });

    it('refuses connections opened by another site', async () => {
      const socket = new WebSocket(url, { headers: { cookie: cookies.alice! }, origin: 'https://evil.example' });
      const status = await new Promise((resolve) => {
        socket.on('unexpected-response', (_request, response) => resolve(response.statusCode));
        socket.on('open', () => resolve('open'));
        socket.on('error', () => undefined);
      });
      expect(status).toBe(403);
    });
  });

  describe('presence', () => {
    it('shows the name from the session, whatever the browser claims', async () => {
      await share('viewer');
      const [alice, bob] = await Promise.all([open('alice'), open('bob')]);
      bob.provider.setAwarenessField('user', { id: 'someone-else', name: 'Alice Martins' });

      const bobSeenByAlice = () => alice.provider.awareness!.getStates().get(bob.liveDocument.clientID)?.user;
      await waitUntil(() => bobSeenByAlice() !== undefined, 'Alice sees Bob');
      expect(bobSeenByAlice()).toMatchObject({ name: 'Bob Chen' });
    });

    it('gives each person a color of their own, the same in all their tabs', async () => {
      await share('viewer');
      const clients = await Promise.all([open('alice'), open('alice'), open('bob')]);
      clients.forEach((client) => client.provider.setAwarenessField('cursor', null));
      const [alice, aliceInOtherTab, bob] = clients;
      // Seen from another browser, because the server does not send a person back to themselves.
      const colorOf = (client: LiveClient) =>
        ((client === bob ? alice : bob).provider.awareness!.getStates().get(client.liveDocument.clientID)?.user as { colorIndex?: number } | undefined)?.colorIndex;
      await waitUntil(() => clients.every((client) => colorOf(client) !== undefined), 'everyone is listed');
      expect(colorOf(aliceInOtherTab)).toBe(colorOf(alice));
      expect(colorOf(bob)).not.toBe(colorOf(alice));
    });

    it('removes someone from the list when they leave', async () => {
      await share('viewer');
      const [alice, bob] = await Promise.all([open('alice'), open('bob')]);
      bob.provider.setAwarenessField('cursor', null);
      const isBobThere = () => alice.provider.awareness!.getStates().has(bob.liveDocument.clientID);
      await waitUntil(isBobThere, 'Alice sees Bob');
      bob.close();
      await waitUntil(() => !isBobThere(), 'Bob is gone');
    });
  });

  describe('content nobody could produce in the editor', () => {
    async function openTogether() {
      await share('editor');
      return Promise.all([open('alice'), open('bob')]);
    }

    /** Everything the other person's browser received, including what was removed afterwards. */
    function recordOf(client: LiveClient) {
      const received: string[] = [];
      client.liveDocument.on('update', () => {
        received.push(client.text() + JSON.stringify([client.canvas.toJSON(), client.details.toJSON()]));
      });
      return received;
    }

    it.each<[string, (client: LiveClient) => void]>([
      [
        'a drawing with invalid shapes',
        ({ content }) => {
          const drawing = new Y.XmlElement('drawing');
          drawing.setAttribute('drawingId', 'forbidden');
          drawing.setAttribute('elements', [{ id: 'broken' }] as never);
          content.push([drawing]);
        },
      ],
      [
        'a picture from another site',
        ({ content }) => {
          const image = new Y.XmlElement('image');
          image.setAttribute('src', 'https://forbidden.example/pixel.png');
          content.push([image]);
        },
      ],
      ['an unknown kind of block', ({ content }) => content.push([new Y.XmlElement('forbidden')])],
      [
        'an invalid block inside a valid one',
        ({ content }) => {
          const quote = new Y.XmlElement('blockquote');
          quote.insert(0, [new Y.XmlElement('forbidden')]);
          content.push([quote]);
        },
      ],
      ['an invalid shape on the canvas', ({ canvas }) => canvas.set('forbidden', { element: { id: 'forbidden' } } as never)],
      ['a shape stored under another id', ({ canvas }) => canvas.set('forbidden', { element: SHAPE, order: 0 } as never)],
      [
        'a font that carries other styles',
        ({ content }) => {
          const paragraph = new Y.XmlElement('paragraph');
          const text = new Y.XmlText();
          paragraph.insert(0, [text]);
          text.insert(0, 'styled', { textStyle: { fontFamily: 'x; background: url(//forbidden.example)' } });
          content.push([paragraph]);
        },
      ],
      ['an unknown detail', ({ details }) => details.set('legacyCanvas', { elements: ['forbidden'] })],
    ])('removes %s before others receive it', async (_what, attack) => {
      const [alice, bob] = await openTogether();
      const received = recordOf(alice);

      attack(bob);
      bob.addParagraph('Normal text');

      await waitUntil(() => alice.text().includes('Normal text'), 'the valid change arrives');
      expect(received.join('\n')).not.toContain('forbidden');
      await waitUntil(() => !JSON.stringify([bob.text(), bob.canvas, bob.details]).includes('forbidden'), 'Bob is corrected');
    });

    it('removes a drawing whose shapes are replaced with invalid ones', async () => {
      const [alice, bob] = await openTogether();
      const drawing = new Y.XmlElement('drawing');
      drawing.setAttribute('drawingId', 'drawing-1');
      drawing.setAttribute('elements', EXAMPLE_ELEMENTS as never);
      bob.content.push([drawing]);
      await waitUntil(() => alice.text().includes('drawing-1'), 'the drawing arrives');

      drawing.setAttribute('elements', 'broken' as never);
      await waitUntil(() => !alice.text().includes('drawing-1'), 'the drawing is removed');
      expect(alice.text()).not.toContain('broken');
    });
  });
});
