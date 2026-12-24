import { hash } from 'bcryptjs';
import { eq } from 'drizzle-orm';
import type { Database } from './client.js';
import {
  ARCHITECTURE_CANVAS_SCENE,
  ARCHITECTURE_DOCUMENT_HTML,
  ON_CALL_HANDBOOK_HTML,
  POSTMORTEM_DOCUMENT_HTML,
  RELEASE_CHECKLIST_HTML,
  RFC_DOCUMENT_HTML,
  WELCOME_CANVAS_SCENE,
  WELCOME_DOCUMENT_HTML,
} from './demo-content.js';
import { documents, documentShares, teamMembers, teams, users } from './schema.js';

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000);

/** Shared password for every demo account. Documented in the README and on the login page. */
export const DEMO_PASSWORD = 'demo1234';

export const DEMO_USERS = [
  { email: 'alice@example.com', name: 'Alice Martins' },
  { email: 'bob@example.com', name: 'Bob Chen' },
  { email: 'carol@example.com', name: 'Carol Silva' },
] as const;

/**
 * Creates the demo accounts that do not exist yet. Safe to run on every startup.
 * Personal documents are only created together with Alice, so they are never duplicated.
 * `accountIds` (by email) re-creates accounts under known ids, which keeps their sessions valid.
 */
export async function seedDemoData(db: Database, accountIds: ReadonlyMap<string, string> = new Map()): Promise<void> {
  const passwordHash = await hash(DEMO_PASSWORD, 10);
  const userIdsByEmail = new Map<string, string>();
  let aliceWasCreated = false;

  for (const demoUser of DEMO_USERS) {
    const [existingUser] = await db.select().from(users).where(eq(users.email, demoUser.email));
    if (existingUser) {
      userIdsByEmail.set(demoUser.email, existingUser.id);
      continue;
    }

    const [createdUser] = await db
      .insert(users)
      .values({ ...demoUser, passwordHash, id: accountIds.get(demoUser.email) })
      .returning({ id: users.id });
    userIdsByEmail.set(demoUser.email, createdUser!.id);
    if (demoUser.email === 'alice@example.com') {
      aliceWasCreated = true;
    }
  }

  await seedDemoTeams(db, userIdsByEmail);

  if (!aliceWasCreated) {
    return;
  }

  const [welcomeDocument] = await db
    .insert(documents)
    .values({
      ownerId: userIdsByEmail.get('alice@example.com')!,
      title: 'Welcome to Dofa',
      contentHtml: WELCOME_DOCUMENT_HTML,
      canvasScene: WELCOME_CANVAS_SCENE,
    })
    .returning({ id: documents.id });

  await db.insert(documentShares).values({
    documentId: welcomeDocument!.id,
    userId: userIdsByEmail.get('bob@example.com')!,
    role: 'editor',
  });

  // Older than the welcome document, which stays first in the list.
  await db.insert(documents).values([
    {
      ownerId: userIdsByEmail.get('alice@example.com')!,
      title: 'Checkout architecture',
      contentHtml: ARCHITECTURE_DOCUMENT_HTML,
      canvasScene: ARCHITECTURE_CANVAS_SCENE,
      updatedAt: hoursAgo(3),
    },
    {
      ownerId: userIdsByEmail.get('alice@example.com')!,
      title: 'Postmortem: order emails sent twice',
      contentHtml: POSTMORTEM_DOCUMENT_HTML,
      updatedAt: hoursAgo(26),
    },
  ]);

  const [rfcDocument] = await db
    .insert(documents)
    .values({
      ownerId: userIdsByEmail.get('bob@example.com')!,
      title: 'RFC: Idempotent payment webhooks',
      contentHtml: RFC_DOCUMENT_HTML,
    })
    .returning({ id: documents.id });

  await db.insert(documentShares).values({
    documentId: rfcDocument!.id,
    userId: userIdsByEmail.get('alice@example.com')!,
    role: 'viewer',
  });
}

/** Alice works on two projects with different people: the demo for team workspaces. */
const DEMO_TEAMS = [
  {
    name: 'Mobile app',
    memberEmails: ['alice@example.com', 'bob@example.com'],
    document: {
      ownerEmail: 'bob@example.com',
      title: 'Release checklist',
      contentHtml: RELEASE_CHECKLIST_HTML,
    },
  },
  {
    name: 'Platform',
    memberEmails: ['alice@example.com', 'carol@example.com'],
    document: {
      ownerEmail: 'carol@example.com',
      title: 'On-call handbook',
      contentHtml: ON_CALL_HANDBOOK_HTML,
    },
  },
];

/** Creates the demo teams once: only when no team exists yet, so it also runs on an existing database. */
async function seedDemoTeams(db: Database, userIdsByEmail: Map<string, string>): Promise<void> {
  const [anyTeam] = await db.select({ id: teams.id }).from(teams).limit(1);
  if (anyTeam) {
    return;
  }

  for (const demoTeam of DEMO_TEAMS) {
    const creatorId = userIdsByEmail.get(demoTeam.memberEmails[0]!)!;
    const [team] = await db.insert(teams).values({ name: demoTeam.name, createdBy: creatorId }).returning({ id: teams.id });
    await db
      .insert(teamMembers)
      .values(demoTeam.memberEmails.map((email) => ({ teamId: team!.id, userId: userIdsByEmail.get(email)! })));
    await db.insert(documents).values({
      ownerId: userIdsByEmail.get(demoTeam.document.ownerEmail)!,
      teamId: team!.id,
      title: demoTeam.document.title,
      contentHtml: demoTeam.document.contentHtml,
    });
  }
}
