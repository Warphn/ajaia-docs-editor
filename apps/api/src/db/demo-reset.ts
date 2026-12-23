import { asc, eq, inArray } from 'drizzle-orm';
import type { Database } from './client.js';
import { users } from './schema.js';
import { DEMO_USERS, seedDemoData } from './seed.js';

const MILLISECONDS_PER_HOUR = 60 * 60 * 1000;
const DEMO_EMAILS = DEMO_USERS.map((demoUser) => demoUser.email);

/**
 * Restores the public demo when the last restore is older than the interval. Returns whether it ran.
 *
 * Deleting the demo accounts cascades to everything visitors created with them. The accounts are
 * re-created with the same ids, so open sessions stay valid, and their creation date doubles as the
 * date of the last restore (no extra table).
 */
export async function resetDemoDataIfDue(db: Database, intervalHours: number, now = new Date()): Promise<boolean> {
  return db.transaction(async (transaction) => {
    // The lock makes a second instance (during a deploy) wait instead of restoring at the same time.
    const existingUsers = await transaction
      .select({ id: users.id, email: users.email, createdAt: users.createdAt })
      .from(users)
      .where(inArray(users.email, DEMO_EMAILS))
      .orderBy(asc(users.email))
      .for('update');

    const lastRestore = existingUsers[0]?.createdAt;
    if (!lastRestore || now.getTime() - lastRestore.getTime() < intervalHours * MILLISECONDS_PER_HOUR) {
      return false;
    }

    for (const existingUser of existingUsers) {
      await transaction.delete(users).where(eq(users.id, existingUser.id));
    }
    await seedDemoData(transaction, new Map(existingUsers.map((user) => [user.email, user.id])));
    return true;
  });
}
