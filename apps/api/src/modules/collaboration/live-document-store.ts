import { createHash } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import * as Y from 'yjs';
import type { Database } from '../../db/client.js';
import { documents } from '../../db/schema.js';
import { notFound } from '../../lib/errors.js';
import { DOCUMENT_NOT_FOUND_MESSAGE } from '../documents/document-access.js';
import { createLiveState, isValidTitle, livePartsOf, readLiveDocument } from './live-document.js';
import { resolveDuplicates } from './resolve-duplicates.js';

/** Changes made while loading or storing do not need to be stored again. */
const FROM_STORE = { source: 'local' as const, skipStoreHooks: true };

const storedStateHash = sql<string | null>`md5(${documents.collabState})`;
const hashOf = (state: Uint8Array) => createHash('md5').update(state).digest('hex');

/** Reads and writes live documents. The HTML and canvas columns are a readable copy of the live state. */
export function createLiveDocumentStore(db: Database) {
  const lastStateHashes = new WeakMap<Y.Doc, string>();

  async function load(documentId: string, liveDocument: Y.Doc): Promise<void> {
    await db.transaction(async (transaction) => {
      const [stored] = await transaction
        .select({
          title: documents.title,
          contentHtml: documents.contentHtml,
          canvasScene: documents.canvasScene,
          collabState: documents.collabState,
        })
        .from(documents)
        .where(eq(documents.id, documentId))
        .for('update');
      if (!stored) {
        throw notFound(DOCUMENT_NOT_FOUND_MESSAGE);
      }
      let state = stored.collabState;
      if (!state) {
        // Stored before anyone receives it: converting the same HTML twice gives two unrelated
        // versions, and a browser holding the first one would merge both into duplicated text.
        state = createLiveState(stored);
        await transaction.update(documents).set({ collabState: state }).where(eq(documents.id, documentId));
      }
      Y.applyUpdate(liveDocument, state, FROM_STORE);
      const { details } = livePartsOf(liveDocument);
      if (!isValidTitle(details.get('title'))) {
        // The last person left while the title was empty.
        liveDocument.transact(() => details.set('title', stored.title), FROM_STORE);
      }
      lastStateHashes.set(liveDocument, hashOf(state));
    });
  }

  async function save(documentId: string, liveDocument: Y.Doc): Promise<void> {
    await db.transaction(async (transaction) => {
      const [stored] = await transaction
        .select({ stateHash: storedStateHash })
        .from(documents)
        .where(eq(documents.id, documentId))
        .for('update');
      if (!stored) {
        return; // Deleted while someone still had it open.
      }
      // During a deploy two servers run for a moment: merge what the other one stored, never replace it.
      if (stored.stateHash !== lastStateHashes.get(liveDocument)) {
        const [other] = await transaction
          .select({ collabState: documents.collabState })
          .from(documents)
          .where(eq(documents.id, documentId));
        if (other?.collabState) {
          Y.applyUpdate(liveDocument, other.collabState, FROM_STORE);
        }
      }
      resolveDuplicates(liveDocument, FROM_STORE);
      const state = Y.encodeStateAsUpdate(liveDocument);
      const { title, contentHtml, canvasScene } = readLiveDocument(liveDocument);
      await transaction
        .update(documents)
        .set({
          collabState: state,
          contentHtml,
          canvasScene,
          ...(title !== null && { title }),
          version: sql`${documents.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(documents.id, documentId));
      lastStateHashes.set(liveDocument, hashOf(state));
    });
  }

  return { load, save };
}
