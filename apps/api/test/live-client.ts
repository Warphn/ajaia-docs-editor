import { HocuspocusProvider, HocuspocusProviderWebsocket } from '@hocuspocus/provider';
import WebSocket from 'ws';
import * as Y from 'yjs';
import { DEMO_PASSWORD } from '../src/db/seed.js';
import { SESSION_COOKIE_NAME } from '../src/lib/authentication.js';
import { COLLABORATION_PATH } from '../src/modules/collaboration/collaboration.routes.js';
import { livePartsOf } from '../src/modules/collaboration/live-document.js';
import type { TestContext } from './test-app.js';

export async function signIn(context: TestContext, email: string): Promise<string> {
  const response = await context.app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email, password: DEMO_PASSWORD },
  });
  return `${SESSION_COOKIE_NAME}=${response.cookies[0]!.value}`;
}

/** Starts listening on a free port: live connections need a real one. */
export async function listen(context: TestContext): Promise<string> {
  const address = await context.app.listen({ port: 0, host: '127.0.0.1' });
  return address.replace('http', 'ws') + COLLABORATION_PATH;
}

export async function waitUntil(condition: () => boolean | Promise<boolean>, what: string, timeoutMs = 5_000) {
  const deadline = Date.now() + timeoutMs;
  while (!(await condition())) {
    if (Date.now() > deadline) {
      throw new Error(`Timed out waiting until ${what}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

export type LiveClient = ReturnType<typeof openLive>;

/**
 * Opens a document the way a browser tab does, with the given session cookie. `ignoresClosing` is a
 * modified browser that does not react when the server ends its access.
 */
export function openLive(
  url: string,
  documentId: string,
  cookie: string | null,
  liveDocument = new Y.Doc(),
  { ignoresClosing = false } = {},
) {
  class WebSocketWithCookie extends WebSocket {
    constructor(address: string) {
      super(address, { headers: cookie === null ? {} : { cookie } });
    }
  }
  const refusals: string[] = [];
  const connection = new HocuspocusProviderWebsocket({
    url,
    WebSocketPolyfill: WebSocketWithCookie,
    delay: 20,
    minDelay: 20,
  });
  const provider = new HocuspocusProvider({
    websocketProvider: connection,
    name: documentId,
    document: liveDocument,
    onAuthenticationFailed: ({ reason }) => refusals.push(reason),
    onAuthenticated: () => provider.awareness?.setLocalState(provider.awareness.getLocalState()),
    onClose: () => {
      if (!ignoresClosing && connection.webSocket?.readyState === WebSocket.OPEN) {
        void provider.authenticate();
      }
    },
  });
  provider.attach();
  const { content, canvas, details } = livePartsOf(liveDocument);

  return {
    provider,
    connection,
    liveDocument,
    content,
    canvas,
    details,
    refusals,
    text: () => content.toString(),
    /** Adds a paragraph at the end of the document. */
    addParagraph(text: string) {
      const paragraph = new Y.XmlElement('paragraph');
      paragraph.insert(0, [new Y.XmlText(text)]);
      content.push([paragraph]);
    },
    whenReady: () => waitUntil(() => provider.isSynced, 'the document is synced'),
    whenSaved: () => waitUntil(() => !provider.hasUnsyncedChanges, 'changes reach the server'),
    close() {
      provider.destroy();
      connection.destroy();
    },
  };
}
