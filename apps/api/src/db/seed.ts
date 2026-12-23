import { hash } from 'bcryptjs';
import { eq } from 'drizzle-orm';
import type { Database } from './client.js';
import { RFC_DOCUMENT_HTML, WELCOME_CANVAS_SCENE, WELCOME_DOCUMENT_HTML } from './demo-content.js';
import { documents, documentShares, teamMembers, teams, users } from './schema.js';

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
      title: 'Mobile app — release checklist',
      contentHtml:
        '<h1>Release checklist</h1><p>Shared with everyone in the <strong>Mobile app</strong> team.</p>' +
        '<ul><li>Freeze the release branch</li><li>Run the smoke tests</li><li>Update the store notes</li></ul>',
    },
  },
  {
    name: 'Platform',
    memberEmails: ['alice@example.com', 'carol@example.com'],
    document: {
      ownerEmail: 'carol@example.com',
      title: 'Platform — on-call handbook',
      contentHtml:
        '<h1>On-call handbook</h1><p>Shared with everyone in the <strong>Platform</strong> team.</p>' +
        '<ol><li>Acknowledge the alert</li><li>Check the dashboards</li><li>Write the incident note</li></ol>',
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
