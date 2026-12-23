import { Hocuspocus } from '@hocuspocus/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '../../db/client.js';
import { users } from '../../db/schema.js';
import { canEdit } from '../../lib/access-control.js';
import { AppError } from '../../lib/errors.js';
import { loadAccessibleDocument } from '../documents/document-access.js';
import { guardContent } from './content-guard.js';
import { isValidTitle, livePartsOf } from './live-document.js';
import { createLiveDocumentStore } from './live-document-store.js';

/** How long changes wait to be stored together, and the longest they can wait while people keep typing. */
const STORE_DELAY_MS = 2_000;
const MAX_STORE_DELAY_MS = 10_000;

/** Tells the client to connect again, which checks its access from scratch. */
const RECONNECT = { code: 4205, reason: 'Reset Connection' };

/** Sent to the client when it may not open the document (handled in apps/web/src/live). */
export type RefusalReason = 'unauthenticated' | 'not-found';

const NO_COLOR = -1;

export interface LiveSocket {
  send: (data: string | ArrayBufferLike | Blob | ArrayBufferView) => void;
  close: (code?: number, reason?: string) => void;
  readonly readyState: number;
}

/** One open browser tab. */
interface Visitor {
  socket: LiveSocket;
  userId: string | null;
  documentId: string | null;
  userName: string;
  /** Position in the browser's list of colors (apps/web/src/live/presence.ts). */
  colorIndex: number;
  /** Id of the tab in the presence list, which it may only use for itself. */
  presenceId: number | null;
}

interface ConnectionContext {
  visitor: Visitor;
}

export interface CollaborationServiceOptions {
  db: Database;
  storeDelayMs?: number | undefined;
}

function refuse(reason: RefusalReason): never {
  throw Object.assign(new Error(reason), { reason });
}

/**
 * Live editing: everyone with a document open is connected to one shared copy of it, kept in memory
 * while in use. Yjs merges simultaneous changes; Hocuspocus is the server side of its protocol.
 */
export function createCollaborationService({ db, storeDelayMs = STORE_DELAY_MS }: CollaborationServiceOptions) {
  const store = createLiveDocumentStore(db);
  const visitors = new Set<Visitor>();

  /** Everyone in a document gets a different color, and keeps it while others come and go. */
  function chooseColor(visitor: Visitor): number {
    const others = [...visitors].filter(
      (other) => other !== visitor && other.documentId === visitor.documentId && other.colorIndex !== NO_COLOR,
    );
    const ownOtherTab = others.find(({ userId }) => userId === visitor.userId);
    if (ownOtherTab) {
      return ownOtherTab.colorIndex;
    }
    const usedColors = new Set(others.map(({ colorIndex }) => colorIndex));
    let colorIndex = 0;
    while (usedColors.has(colorIndex)) {
      colorIndex += 1;
    }
    return colorIndex;
  }

  async function authenticate(visitor: Visitor, documentName: string): Promise<{ isReadOnly: boolean }> {
    if (visitor.userId === null) {
      refuse('unauthenticated');
    }
    if (!z.uuid().safeParse(documentName).success) {
      refuse('not-found');
    }
    // Set before checking the access, so a change of access made meanwhile also closes this connection.
    visitor.documentId = documentName;
    try {
      const { access } = await loadAccessibleDocument(db, visitor.userId, documentName);
      const [user] = await db.select({ name: users.name }).from(users).where(eq(users.id, visitor.userId));
      visitor.userName = user?.name ?? '';
      visitor.colorIndex = chooseColor(visitor);
      return { isReadOnly: !canEdit(access) };
    } catch (error) {
      if (error instanceof AppError && error.statusCode === 404) {
        refuse('not-found');
      }
      throw error;
    }
  }

  const hocuspocus = new Hocuspocus<ConnectionContext>({
    quiet: true,
    debounce: storeDelayMs,
    maxDebounce: MAX_STORE_DELAY_MS,

    async onAuthenticate({ context, documentName, connectionConfig }) {
      const { isReadOnly } = await authenticate(context.visitor, documentName);
      connectionConfig.readOnly = isReadOnly;
    },

    async onLoadDocument({ document, documentName }) {
      await store.load(documentName, document);
      guardContent(document);
    },

    // Names and colors come from the server, not from the browser, so nobody can appear as someone else.
    async beforeHandleAwareness({ context, states, removedClients }) {
      if (!context) {
        return;
      }
      const { visitor } = context;
      visitor.presenceId ??= [...states.keys()][0] ?? null;
      for (const [presenceId, state] of states) {
        if (presenceId === visitor.presenceId) {
          state.user = { id: visitor.userId, name: visitor.userName, colorIndex: visitor.colorIndex };
        } else {
          states.delete(presenceId);
        }
      }
      for (const presenceId of removedClients) {
        if (presenceId !== visitor.presenceId) {
          removedClients.delete(presenceId);
        }
      }
    },

    async onStoreDocument({ document, documentName }) {
      await store.save(documentName, document);
    },
  });

  /**
   * Ends someone's access to the document at once, without closing the socket: a proxy can take many
   * seconds to pass that on, and messages would still be accepted meanwhile. The browser is told in an
   * ordinary message and asks for access again, which is checked from scratch.
   */
  function endAccess(visitor: Visitor) {
    const connections = hocuspocus.documents.get(visitor.documentId ?? '')?.getConnections() ?? [];
    const connection = connections.find(({ context }) => (context as ConnectionContext).visitor === visitor);
    if (connection) {
      connection.close(RECONNECT);
    } else {
      visitor.socket.close(RECONNECT.code, RECONNECT.reason); // Still opening the document.
    }
  }

  const reconnect = (shouldReconnect: (visitor: Visitor) => boolean) =>
    [...visitors].filter(shouldReconnect).forEach(endAccess);

  return {
    /** Connects a browser tab. `userId` is null when it has no valid session. */
    connect(socket: LiveSocket, request: Request, userId: string | null) {
      const visitor: Visitor = { socket, userId, documentId: null, userName: '', colorIndex: NO_COLOR, presenceId: null };
      visitors.add(visitor);
      const connection = hocuspocus.handleConnection(socket, request, { visitor });
      return {
        receive: (data: Uint8Array) => connection.handleMessage(data),
        /** The browser answered a ping: it is still there, even if silent. */
        confirmPresence: () => connection.touch(),
        close(code: number, reason: string) {
          visitors.delete(visitor);
          connection.handleClose({ code, reason } as CloseEvent);
        },
      };
    },
    /** Title of a document being edited, which can be newer than the stored one. */
    liveTitleOf(documentId: string): string | undefined {
      const liveDocument = hocuspocus.documents.get(documentId);
      const title = liveDocument && livePartsOf(liveDocument).details.get('title');
      return isValidTitle(title) ? title.trim() : undefined;
    },
    /** Applies a change of access right away for someone who has the document open. */
    refreshAccess(documentId: string, userId: string) {
      reconnect((visitor) => visitor.documentId === documentId && visitor.userId === userId);
    },
    /** The document was deleted: whoever has it open finds out by reconnecting. */
    closeDocument(documentId: string) {
      reconnect((visitor) => visitor.documentId === documentId);
    },
    closeAllDocuments() {
      reconnect(() => true);
    },
    /** Stores pending changes and disconnects everyone. */
    shutDown: () => hocuspocus.destroy(),
  };
}

export type CollaborationService = ReturnType<typeof createCollaborationService>;
