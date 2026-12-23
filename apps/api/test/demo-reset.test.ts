import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { resetDemoDataIfDue } from '../src/db/demo-reset.js';
import { documents, teams, users } from '../src/db/schema.js';
import { DEMO_PASSWORD } from '../src/db/seed.js';
import { createTestApp, type TestContext } from './test-app.js';

const INTERVAL_HOURS = 24;
const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000);

describe('demo reset', () => {
  let context: TestContext;
  let aliceCookie: string;

  beforeEach(async () => {
    context = await createTestApp();
    const login = await context.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'alice@example.com', password: DEMO_PASSWORD },
    });
    aliceCookie = String(login.headers['set-cookie']).split(';')[0]!;
  });

  afterEach(async () => {
    // Leaves a shared Postgres server as the other suites expect it.
    await resetDemoDataIfDue(context.db, INTERVAL_HOURS, hoursFromNow(48));
    await context.close();
  });

  const documentTitles = async () =>
    (await context.db.select({ title: documents.title }).from(documents)).map((row) => row.title).sort();

  async function vandalizeDemo() {
    const [welcomeDocument] = await context.db.select().from(documents).where(eq(documents.title, 'Welcome to Dofa'));
    await context.db.delete(documents).where(eq(documents.id, welcomeDocument!.id));
    await context.db.update(documents).set({ contentHtml: '<p>spam</p>' });
    await context.db.insert(documents).values({ ownerId: welcomeDocument!.ownerId, title: 'Spam' });
    await context.db.insert(teams).values({ name: 'Spam team', createdBy: welcomeDocument!.ownerId });
  }

  it('removes what visitors created and brings the examples back once the interval has passed', async () => {
    await resetDemoDataIfDue(context.db, INTERVAL_HOURS, hoursFromNow(48));
    const originalTitles = await documentTitles();
    await vandalizeDemo();

    expect(await resetDemoDataIfDue(context.db, INTERVAL_HOURS, hoursFromNow(25))).toBe(true);
    expect(await documentTitles()).toEqual(originalTitles);
    expect((await context.db.select().from(documents)).some((row) => row.contentHtml.includes('spam'))).toBe(false);
    expect((await context.db.select().from(teams)).map((team) => team.name).sort()).toEqual(['Mobile app', 'Platform']);
  });

  it('changes nothing before the interval has passed', async () => {
    await resetDemoDataIfDue(context.db, INTERVAL_HOURS, hoursFromNow(48));
    await vandalizeDemo();

    expect(await resetDemoDataIfDue(context.db, INTERVAL_HOURS, hoursFromNow(23))).toBe(false);
    expect(await documentTitles()).toContain('Spam');
  });

  it('starts a new interval after each restore', async () => {
    expect(await resetDemoDataIfDue(context.db, INTERVAL_HOURS, hoursFromNow(25))).toBe(true);
    expect(await resetDemoDataIfDue(context.db, INTERVAL_HOURS)).toBe(false);
  });

  it('keeps visitors signed in', async () => {
    await resetDemoDataIfDue(context.db, INTERVAL_HOURS, hoursFromNow(25));
    const response = await context.app.inject({ method: 'POST', url: '/api/documents', headers: { cookie: aliceCookie }, payload: {} });

    expect(response.statusCode).toBe(201);
  });

  it('never touches accounts that are not part of the demo', async () => {
    const [realUser] = await context.db
      .insert(users)
      .values({ email: 'real.person@example.org', name: 'Real Person', passwordHash: 'unused' })
      .returning();
    await context.db.insert(documents).values({ ownerId: realUser!.id, title: 'Real work' });

    await resetDemoDataIfDue(context.db, INTERVAL_HOURS, hoursFromNow(25));

    expect(await documentTitles()).toContain('Real work');
    await context.db.delete(users).where(eq(users.id, realUser!.id));
  });

  it('tells the sign-in page about the interval, or null when resets are off', async () => {
    const demoApp = await buildApp({ db: context.db, jwtSecret: 'test-secret', isProduction: false, demoResetHours: 24 });
    const withReset = await demoApp.inject({ method: 'GET', url: '/api/demo' });
    const withoutReset = await context.app.inject({ method: 'GET', url: '/api/demo' });
    await demoApp.close();

    expect(withReset.json()).toEqual({ resetIntervalHours: 24 });
    expect(withoutReset.json()).toEqual({ resetIntervalHours: null });
  });
});
