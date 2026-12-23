import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { documents } from '../../db/schema.js';
import { canEdit } from '../../lib/access-control.js';
import { conflict, forbidden } from '../../lib/errors.js';
import { loadAccessibleDocument } from '../documents/document-access.js';
import type { CanvasScene, SaveCanvasBody, StoredCanvasScene } from './canvas.schemas.js';

/** Fingerprint of the stored scene: detects concurrent edits without a version column. Null without a scene. */
const storedRevision = sql<string | null>`md5(${documents.canvasScene}::text)`;

interface CanvasSnapshot<Scene> {
  scene: Scene;
  revision: string | null;
}

export function createCanvasService(db: Database) {
  /** Anyone who can open the document sees its canvas. */
  async function getCanvas(userId: string, documentId: string): Promise<CanvasSnapshot<StoredCanvasScene | null>> {
    await loadAccessibleDocument(db, userId, documentId);
    const [row] = await db
      .select({ scene: documents.canvasScene, revision: storedRevision })
      .from(documents)
      .where(eq(documents.id, documentId));
    return row ?? { scene: null, revision: null };
  }

  /**
   * Replaces the whole scene, unless it changed since the client loaded it. A drawing moved out of the
   * document exists only here, so someone with an older copy open must not overwrite it.
   */
  async function saveCanvas(
    userId: string,
    documentId: string,
    { baseRevision, ...scene }: SaveCanvasBody,
  ): Promise<CanvasSnapshot<CanvasScene>> {
    const { access } = await loadAccessibleDocument(db, userId, documentId);
    if (!canEdit(access)) {
      throw forbidden('You have view-only access to this document.');
    }
    const [saved] = await db
      .update(documents)
      .set({ canvasScene: scene })
      .where(and(eq(documents.id, documentId), sql`${storedRevision} is not distinct from ${baseRevision}::text`))
      .returning({ revision: storedRevision });
    if (!saved) {
      throw conflict('The drawings were changed by someone else. Reload to get the latest version.');
    }
    return { scene, revision: saved.revision };
  }

  return { getCanvas, saveCanvas };
}

export type CanvasService = ReturnType<typeof createCanvasService>;
