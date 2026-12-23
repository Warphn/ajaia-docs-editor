import fastifyWebsocket from '@fastify/websocket';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { sessionSecurity } from '../../lib/authentication.js';
import { AppError, errorResponseSchema, forbidden } from '../../lib/errors.js';
import type { CollaborationService } from './collaboration.service.js';

interface CollaborationRoutesOptions {
  collaborationService: CollaborationService;
}

export const COLLABORATION_PATH = '/api/collaboration';
/** One message can carry a whole document that was edited offline, with its embedded images. */
const MAX_MESSAGE_BYTES = 10 * 1024 * 1024;
const PING_INTERVAL_MS = 30_000;
/** Longest delay a timer accepts; sessions are shorter than this. */
const MAX_TIMER_MS = 2 ** 31 - 1;

/** Browsers send cookies with WebSockets opened by any site, so other sites must be turned away here. */
async function requireSameOrigin(request: FastifyRequest) {
  const { origin } = request.headers;
  if (origin !== undefined && (!URL.canParse(origin) || new URL(origin).host !== request.host)) {
    throw forbidden('Live editing is only available from this site.');
  }
}

/** The connection is refused later, inside the protocol, because browsers hide why an upgrade failed. */
async function readSession(request: FastifyRequest) {
  await request.jwtVerify().catch(() => undefined);
}

function toWebRequest(request: FastifyRequest): Request {
  return new Request(new URL(request.url, `http://${request.host}`));
}

export const collaborationRoutes: FastifyPluginAsyncZod<CollaborationRoutesOptions> = async (app, options) => {
  const { collaborationService } = options;
  await app.register(fastifyWebsocket, { options: { maxPayload: MAX_MESSAGE_BYTES } });
  // Before the server stops listening and the database closes.
  app.addHook('preClose', () => collaborationService.shutDown());

  app.route({
    method: 'GET',
    url: COLLABORATION_PATH,
    preValidation: [requireSameOrigin, readSession],
    schema: {
      tags: ['collaboration'],
      summary: 'Edit a document live (WebSocket)',
      description:
        'Upgrades to a WebSocket that speaks the [Hocuspocus](https://tiptap.dev/docs/hocuspocus) protocol: ' +
        'Yjs updates plus presence. The document name is the document id. Viewers receive every change, but ' +
        'theirs are ignored. The connection is refused inside the protocol with `unauthenticated` or ' +
        '`not-found`; names shown to others come from the session. Title, text and drawings change only ' +
        'here, and are stored about 2 seconds after the last change.',
      security: sessionSecurity,
      response: {
        403: errorResponseSchema.describe('Opened from another site'),
        426: errorResponseSchema.describe('Requested without a WebSocket'),
      },
    },
    handler: async () => {
      throw new AppError(426, 'UPGRADE_REQUIRED', 'Live editing needs a WebSocket connection.');
    },
    wsHandler: (socket, request) => {
      const session = request.user as { sub: string; exp?: number } | null | undefined;
      const connection = collaborationService.connect(socket, toWebRequest(request), session?.sub ?? null);
      const pingTimer = setInterval(() => socket.ping(), PING_INTERVAL_MS);
      const sessionTimer = setTimeout(
        () => socket.close(),
        Math.min(session?.exp ? session.exp * 1000 - Date.now() : MAX_TIMER_MS, MAX_TIMER_MS),
      );

      socket.on('message', (data: Buffer) => {
        // A socket being closed by the server still delivers messages for a while.
        if (socket.readyState === socket.OPEN) {
          connection.receive(new Uint8Array(data));
        }
      });
      socket.on('pong', connection.confirmPresence);
      socket.on('error', (error) => request.log.warn(error, 'Live connection failed'));
      socket.on('close', (code, reason) => {
        clearInterval(pingTimer);
        clearTimeout(sessionTimer);
        connection.close(code, reason.toString());
      });
    },
  });
};
