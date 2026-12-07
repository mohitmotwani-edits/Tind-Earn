import 'dotenv/config';
import { test, expect, request, type APIRequestContext } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { NodeSqliteAdapter } from '../lib/database/sqlite-adapter';
import { hash } from 'bcryptjs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { unlink } from 'node:fs/promises';

const db = new PrismaClient({ adapter: new NodeSqliteAdapter(path.resolve('prisma', (process.env.DATABASE_URL ?? 'file:./dev.db').slice(5))) });
const origin = process.env.TINDEARN_TEST_ORIGIN ?? 'http://localhost:3100';
const prefix = 'qa-' + randomUUID().slice(0, 8);
const password = 'TindEarn-QA!2026';
const accounts: Record<string, string> = {};
let worker: APIRequestContext, employer: APIRequestContext, admin: APIRequestContext, stranger: APIRequestContext;
let shiftId: string, applicationId: string, otherApplicationId: string, conversationId: string;
const ownedIds: string[] = [];
const headers = { Origin: origin, 'x-tindearn-client': 'web' };
async function post(context: APIRequestContext, route: string, data: unknown = {}) {
  return context.post('/api/' + route, { data });
}
async function ok(context: APIRequestContext, route: string, data: unknown = {}) {
  const response = await post(context, route, data);
  expect(response.ok(), `${route}: ${await response.text()}`).toBeTruthy();
  return response.json();
}
test.beforeAll(async () => {
  const passwordHash = await hash(password, 10);
  const skill = await db.skill.findUniqueOrThrow({ where: { name: 'Photography' } });
  for (const role of ['STUDENT', 'BUSINESS', 'ADMIN', 'STRANGER'] as const) {
    const id = `${prefix}-${role.toLowerCase()}`; ownedIds.push(id); accounts[role] = id;
    const business = role === 'BUSINESS';
    await db.user.create({ data: {
      id, name: `QA ${role}`, email: `${id}@example.test`, mobile: '9000000099', passwordHash, role: role === 'STRANGER' ? 'STUDENT' : role, isDemo: true,
      wallet: { create: {} },
      ...(business ? { business: { create: { name: 'QA Event Studio', category: 'Events', address: 'Jaipur QA public venue', description: 'Synthetic local workflow test business.', verification: 'REVIEWED' } } } : role !== 'ADMIN' ? { student: { create: { eligibleAdult: true, city: 'Jaipur', avatar: 'QA' } }, skills: { create: { skillId: skill.id } } } : {}),
    } });
  }
  const contexts = await Promise.all(['STUDENT','BUSINESS','ADMIN','STRANGER'].map(async role => {
    const context = await request.newContext({ baseURL: origin, extraHTTPHeaders: headers });
    const response = await post(context, 'auth/login', { email: `${accounts[role]}@example.test`, password });
    expect(response.ok(), await response.text()).toBeTruthy(); return context;
  }));
  [worker, employer, admin, stranger] = contexts;
});

test.afterAll(async () => {
  for (const context of [worker,employer,admin,stranger]) await context?.dispose();
  try {
    const uploads = await db.portfolioItem.findMany({ where: { userId: { in: ownedIds }, storageKey: { not: null } }, select: { storageKey: true } });
    await db.$transaction(async tx => {
      // Local fixture maintenance only. This SQLite transaction holds the write
      // lock, and restores the guard before commit, including on any rollback.
      await tx.$executeRawUnsafe('DROP TRIGGER ledger_no_delete');
      const applications = { application: { userId: { in: ownedIds } } };
      await tx.rating.deleteMany({ where: { authorId: { in: ownedIds } } });
      await tx.dispute.deleteMany({ where: applications });
      await tx.report.deleteMany({ where: { userId: { in: ownedIds } } });
      await tx.message.deleteMany({ where: { conversation: applications } });
      await tx.conversation.deleteMany({ where: applications });
      await tx.checkIn.deleteMany({ where: applications });
      await tx.shiftOtp.deleteMany({ where: applications });
      await tx.shiftSession.deleteMany({ where: applications });
      await tx.application.deleteMany({ where: { userId: { in: ownedIds } } });
      await tx.ledgerTransaction.deleteMany({ where: { wallet: { userId: { in: ownedIds } } } });
      await tx.withdrawal.deleteMany({ where: { wallet: { userId: { in: ownedIds } } } });
      await tx.wallet.deleteMany({ where: { userId: { in: ownedIds } } });
      await tx.shift.deleteMany({ where: { business: { userId: { in: ownedIds } } } });
      await tx.operatingExpense.deleteMany({ where: { actorId: { in: ownedIds } } });
      await tx.auditLog.deleteMany({ where: { actorId: { in: ownedIds } } });
      await tx.operatingExpense.deleteMany({ where: { actorId: { in: ownedIds } } });
      await tx.user.deleteMany({ where: { id: { in: ownedIds } } });
      await tx.$executeRawUnsafe("CREATE TRIGGER ledger_no_delete BEFORE DELETE ON LedgerTransaction BEGIN SELECT RAISE(ABORT, 'Ledger history is immutable'); END");
    });
    for (const upload of uploads) if (upload.storageKey) await unlink(path.resolve('private-uploads', upload.storageKey)).catch(() => {});
  } finally { await db.$disconnect(); }
});

test('isolated full API journey and security boundaries', async ({ request: anonymous, browser }) => {
  let skillId: string;
  let projectId: string;
  let fileProjectId: string;
  await test.step('enforce sessions, roles and CSRF', async () => {
    expect((await anonymous.get('/api/health')).status()).toBe(200);
    expect((await anonymous.post('/api/auth/login', { data: '{invalid-json', headers: { 'Content-Type': 'application/json' } })).status()).toBe(400);
    expect((await anonymous.get('/api/state')).status()).toBe(401);
    expect((await post(worker, 'admin', { action: 'settings', value: {}, note: 'Unauthorized test' })).status()).toBe(403);
    expect((await worker.post('/api/guard', { data: { enabled: true }, headers: { Origin: 'https://untrusted.example' } })).status()).toBe(403);
    expect((await post(worker, 'shifts', {})).status()).toBe(403);
    const state = await (await worker.get('/api/state')).json();
    expect(state.user.passwordHash).toBeUndefined();
    expect(state.user.sessions).toBeUndefined();
    skillId = state.skills.find((s: {name:string}) => s.name === 'Photography').id;
  });
  await test.step('register ordinary accounts without privileged roles or demo funding', async () => {
    const context = await request.newContext({ baseURL: origin, extraHTTPHeaders: headers });
    try {
      const registration = { name: 'QA New Student', email: `${prefix}-registered@example.test`, mobile: '9000000088', password, role: 'STUDENT', eligibleAdult: true, city: 'Jaipur' };
      expect((await post(context, 'auth/register', { ...registration, role: 'ADMIN' })).status()).toBe(400);
      expect((await post(context, 'auth/register', { ...registration, eligibleAdult: false })).status()).toBe(400);
      await ok(context, 'auth/register', registration);
      const state = await (await context.get('/api/state')).json();
      ownedIds.push(state.user.id);
      expect(state.user.isDemo).toBe(false);
      expect(state.wallet.balancePaise).toBe(0);
      expect(state.academics).toHaveLength(5);
      expect((await post(context, 'auth/register', registration)).status()).toBe(409);
      await ok(context, 'auth/logout');
      expect((await post(context, 'auth/login', { email: registration.email, password: 'incorrect-password' })).status()).toBe(401);
      await ok(context, 'auth/login', { email: registration.email, password });
    } finally { await context.dispose(); }
  });
  await test.step('publish a real persisted business listing with surge pricing', async () => {
    const start = new Date(Date.now() + 4 * 86400000);
    start.setUTCHours(11, 0, 0, 0);
    const shift = await ok(employer, 'shifts', {
      title: `${prefix} Event photographer`, description: 'A synthetic event photography shift for end-to-end testing. Equipment and full supervision are provided.', category: 'Media',
      venue: 'QA community centre, Jaipur', city: 'Jaipur', latitude: 26.9124, longitude: 75.7873,
      startsAt: start.toISOString(), endsAt: new Date(+start + 3 * 3600000).toISOString(), deadline: new Date(+start - 3600000).toISOString(),
      baseRatePaise: 25000, surge: true, capacity: 1, skills: [skillId], safety: 'Public venue with a named on-site supervisor. No worker fees.',
    });
    shiftId = shift.id;
    expect(shift.ratePaise).toBe(37500);
  });
  await test.step('enforce portfolio readiness and Schedule Clash Guard server-side', async () => {
    expect((await post(worker, 'apply/' + shiftId)).status()).toBe(422);
    const response = await worker.post('/api/portfolio', { multipart: { title: 'QA photography sample', description: 'A synthetic project sample for verification.', category: 'Media', url: 'https://example.com/qa-portfolio' } });
    expect(response.ok(), await response.text()).toBeTruthy();
    projectId = (await response.json()).id;
    const invalidFile = await worker.post('/api/portfolio', { multipart: { title: 'Invalid file', description: 'Disallowed executable sample.', category: 'Media', file: { name: 'sample.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>') } } });
    expect(invalidFile.status()).toBe(400);
    const uploaded = await worker.post('/api/portfolio', { multipart: { title: 'QA private document', description: 'A private synthetic portfolio attachment.', category: 'Media', file: { name: 'qa-sample.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF') } } });
    expect(uploaded.ok(), await uploaded.text()).toBeTruthy();
    fileProjectId = (await uploaded.json()).id;
    const ownerFile = await worker.get(`/api/portfolio/${fileProjectId}/file`);
    expect(ownerFile.ok()).toBeTruthy();
    expect(ownerFile.headers()['content-disposition']).toContain('attachment');
    expect(ownerFile.headers()['cache-control']).toContain('private');
    expect((await employer.get(`/api/portfolio/${fileProjectId}/file`)).status()).toBe(403);
    expect((await stranger.get(`/api/portfolio/${fileProjectId}/file`)).status()).toBe(403);
    expect((await post(stranger, `portfolio/${fileProjectId}/delete`)).status()).toBe(404);
    const shift = await db.shift.findUniqueOrThrow({ where: { id: shiftId } });
    const local = new Date(+shift.startsAt + 330 * 60000);
    await ok(worker, 'schedule', { kind: 'academic', label: 'QA overlapping class', day: local.getUTCDay(), startMinute: local.getUTCHours() * 60, endMinute: local.getUTCHours() * 60 + 120 });
    expect((await post(worker, 'apply/' + shiftId)).status()).toBe(409);
    const blocked = await (await worker.get('/api/state')).json();
    expect(blocked.explore.find((s: {id:string}) => s.id === shiftId)).toBeUndefined();
    const blockId = blocked.academics.find((b: {label:string}) => b.label === 'QA overlapping class').id;
    await ok(worker, `schedule/${blockId}/delete`, { kind: 'academic' });
    await ok(worker, 'saved/' + shiftId);
    await ok(worker, 'pass/' + shiftId);
    expect((await (await worker.get('/api/state')).json()).explore.find((s: {id:string}) => s.id === shiftId)).toBeUndefined();
    await ok(worker, 'pass/' + shiftId, { undo: true });
    applicationId = (await ok(worker, 'apply/' + shiftId)).id;
    expect((await employer.get(`/api/portfolio/${fileProjectId}/file`)).status()).toBe(200);
    expect((await post(worker, 'apply/' + shiftId)).status()).toBe(409);
    const sample = await stranger.post('/api/portfolio', { multipart: { title: 'Other QA photography sample', description: 'Synthetic sample for the capacity check.', category: 'Media', url: 'https://example.com/qa-second-sample' } });
    expect(sample.ok()).toBeTruthy();
    otherApplicationId = (await ok(stranger, 'apply/' + shiftId)).id;
  });
  await test.step('accept one worker atomically and create participant-only chat', async () => {
    const shift = await db.shift.findUniqueOrThrow({ where: { id: shiftId } });
    const local = new Date(+shift.startsAt + 330 * 60000);
    await ok(worker, 'schedule', { kind: 'academic', label: 'QA new class after applying', day: local.getUTCDay(), startMinute: local.getUTCHours() * 60, endMinute: local.getUTCHours() * 60 + 60 });
    expect((await post(employer, `applications/${applicationId}/accept`)).status()).toBe(409);
    const schedule = (await (await worker.get('/api/state')).json()).academics;
    await ok(worker, `schedule/${schedule.find((s: {label:string}) => s.label === 'QA new class after applying').id}/delete`, { kind: 'academic' });
    await ok(employer, `applications/${applicationId}/accept`);
    expect((await post(employer, `applications/${applicationId}/accept`)).status()).toBe(409);
    expect((await post(employer, `applications/${otherApplicationId}/accept`)).status()).toBe(409);
    await ok(employer, `applications/${otherApplicationId}/reject`);
    expect((await db.shift.findUniqueOrThrow({ where: { id: shiftId } })).acceptedCount).toBe(1);
    const state = await (await worker.get('/api/state')).json();
    conversationId = state.conversations.find((c: {applicationId:string}) => c.applicationId === applicationId).id;
    await ok(worker, 'chat/' + conversationId, { body: 'Hello! Please confirm the entrance.' });
    await ok(employer, 'chat/' + conversationId, { body: 'Meet the supervisor at the main entrance.' });
    const persisted = await (await worker.get('/api/state')).json();
    expect(persisted.conversations.find((c: {id:string}) => c.id === conversationId).messages).toHaveLength(2);
    expect((await post(stranger, 'chat/' + conversationId, { body: 'Unauthorized message' })).status()).toBe(404);
    await ok(worker, `chat/${conversationId}/block`, { blocked: true });
    expect((await post(employer, 'chat/' + conversationId, { body: 'Blocked message' })).status()).toBe(403);
    await ok(worker, `chat/${conversationId}/block`, { blocked: false });
  });
  await test.step('check in, generate a manager OTP and persist the shift timer', async () => {
    expect((await post(worker, `attendance/${applicationId}/verify`, { otp: '0000' })).status()).toBe(409);
    await ok(worker, `attendance/${applicationId}/check-in`, { demo: true });
    expect((await post(worker, `attendance/${applicationId}/otp`)).status()).toBe(403);
    let otp = await ok(employer, `attendance/${applicationId}/otp`);
    expect(otp.otp).toMatch(/^\d{4}$/);
    const wrong = otp.otp === '0000' ? '0001' : '0000';
    for (let attempt = 0; attempt < 5; attempt++) expect((await post(worker, `attendance/${applicationId}/verify`, { otp: wrong })).status()).toBe(422);
    expect((await post(worker, `attendance/${applicationId}/verify`, { otp: otp.otp })).status()).toBe(429);
    expect((await post(employer, `attendance/${applicationId}/otp`)).status()).toBe(429);
    await db.shiftOtp.update({ where: { applicationId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    otp = await ok(employer, `attendance/${applicationId}/otp`);
    await ok(worker, `attendance/${applicationId}/verify`, { otp: otp.otp });
    expect((await post(worker, `attendance/${applicationId}/verify`, { otp: otp.otp })).status()).toBe(409);
    await ok(worker, `attendance/${applicationId}/simulate`);
    const state = await (await worker.get('/api/state')).json();
    const application = state.applications.find((a: {id:string}) => a.id === applicationId);
    expect(application.status).toBe('IN_PROGRESS');
    expect(application.attendance.demoSeconds).toBeGreaterThan(10780);
    const dispute = await ok(worker, 'disputes', { applicationId, reason: 'Synthetic QA dispute to check that payment is held.' });
    expect((await post(worker, `attendance/${applicationId}/end`)).status()).toBe(409);
    expect((await post(employer, `attendance/${applicationId}/confirm`)).status()).toBe(409);
    await ok(admin, 'admin', { action: 'dispute', id: dispute.id, value: 'RESOLVED', note: 'QA dispute resolved; participants can resume the shift.' });
    const result = await ok(worker, `attendance/${applicationId}/end`);
    expect(result.earningsPaise).toBe(112500);
    expect(result.feePaise).toBe(11250);
  });
  await test.step('hold settlement for insufficient funding, then settle exactly once', async () => {
    expect((await post(employer, `attendance/${applicationId}/confirm`)).status()).toBe(422);
    const fundingKey = randomUUID();
    await ok(employer, 'wallet/fund', { amountPaise: 1000000, idempotencyKey: fundingKey });
    await ok(employer, 'wallet/fund', { amountPaise: 1000000, idempotencyKey: fundingKey });
    await ok(employer, `attendance/${applicationId}/confirm`);
    await ok(employer, `attendance/${applicationId}/confirm`);
    const state = await (await worker.get('/api/state')).json();
    expect(state.wallet.balancePaise).toBe(112500);
    expect(state.wallet.transactions.filter((t: {type:string}) => t.type === 'SHIFT_EARNINGS')).toHaveLength(1);
    const wallet = (await (await employer.get('/api/state')).json()).wallet;
    expect(wallet.balancePaise).toBe(876250);
    expect(wallet.transactions).toHaveLength(3);
  });
  await test.step('withdraw idempotently and retain a reconciled simulated ledger', async () => {
    const idempotencyKey = randomUUID();
    const withdrawal = await ok(worker, 'wallet/withdraw', { amountPaise: 10000, idempotencyKey });
    const repeated = await ok(worker, 'wallet/withdraw', { amountPaise: 10000, idempotencyKey });
    expect(repeated.id).toBe(withdrawal.id);
    expect(withdrawal.status).toBe('SIMULATED');
    expect((await post(worker, 'wallet/withdraw', { amountPaise: 9999999, idempotencyKey: randomUUID() })).status()).toBe(422);
    const wallet = (await (await worker.get('/api/state')).json()).wallet;
    expect(wallet.balancePaise).toBe(102500);
    expect(wallet.transactions.reduce((sum: number, t: {amountPaise:number}) => sum + t.amountPaise, 0)).toBe(wallet.balancePaise);
    await ok(worker, 'ratings', { applicationId, score: 5, comment: 'A clear briefing and friendly supervisor.' });
    await ok(worker, 'notifications/all');
    expect((await (await worker.get('/api/state')).json()).notifications.every((n: {readAt:string|null}) => n.readAt)).toBe(true);
  });
  await test.step('moderate reports with audit history and revoke suspended sessions', async () => {
    const report = await ok(worker, 'reports', { shiftId, reason: 'Synthetic QA report for the moderation workflow.' });
    await ok(admin, 'admin', { action: 'report', id: report.id, value: 'RESOLVED', note: 'QA report reviewed and resolved.' });
    await ok(admin, 'admin', { action: 'suspend', id: accounts.STRANGER, value: true, note: 'QA suspension verifies session revocation.' });
    expect((await stranger.get('/api/state')).status()).toBe(401);
    const state = await (await admin.get('/api/state')).json();
    expect(state.auditLogs.some((log: {targetId:string}) => log.targetId === report.id)).toBe(true);
    expect(state.finance.revenue).toBeGreaterThanOrEqual(11250);
  });
  await test.step('record operating costs separately from payouts and calculate contribution', async () => {
    const before = (await (await admin.get('/api/state')).json()).finance;
    const expense = { category: 'Hosting', description: 'QA recorded operating cost', kind: 'FIXED', amountPaise: 1000, incurredAt: new Date().toISOString() };
    expect((await post(worker, 'admin', { action: 'expense', value: expense, note: 'Unauthorized cost record' })).status()).toBe(403);
    expect((await post(admin, 'admin', { action: 'expense', value: { ...expense, category: 'Settlement reserve' }, note: 'Reserve is not an expense' })).status()).toBe(400);
    await ok(admin, 'admin', { action: 'expense', value: expense, note: 'QA fixed hosting expense recorded.' });
    await ok(admin, 'admin', { action: 'expense', value: { ...expense, category: 'Support', kind: 'VARIABLE', amountPaise: 500 }, note: 'QA variable support expense recorded.' });
    const finance = (await (await admin.get('/api/state')).json()).finance;
    expect(finance.workerPayouts).toBe(before.workerPayouts);
    expect(finance.revenue).toBe(before.revenue);
    expect(finance.operatingExpenses).toBe(before.operatingExpenses + 1500);
    expect(finance.variableExpenses).toBe(before.variableExpenses + 500);
    expect(finance.contribution).toBe(finance.revenue - finance.variableExpenses);
    expect(finance.operatingProfit).toBe(finance.revenue - finance.operatingExpenses);
  });
  await test.step('render each role dashboard and feature page in Chromium', async () => {
    const routes = [
      [worker, 'student', ['dashboard','explore','applications','saved','schedule','portfolio','chat','wallet','profile','notifications']],
      [employer, 'business', ['dashboard','shifts','shifts/new','applicants','active-shifts','chat','finance','profile']],
      [admin, 'admin', ['dashboard','users','businesses','shifts','transactions','reports','disputes','finance','settings']],
    ] as const;
    for (const [apiContext, role, sections] of routes) {
      const context = await browser.newContext({ storageState: await apiContext.storageState(), viewport: { width: 1440, height: 1000 } });
      const page = await context.newPage();
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(page.url() + ': ' + error.message));
      try {
        for (const section of sections) {
          const response = await page.goto(`${origin}/${role}/${section}`);
          expect(response?.ok(), `Render ${role}/${section}`).toBeTruthy();
          await expect(page.locator('h1')).toBeVisible();
          await expect(page.getByRole('status', { name: 'Loading your workspace' })).toHaveCount(0);
          expect(await page.locator('h1').textContent()).toBeTruthy();
        }
        if (role === 'student') {
          await page.goto(origin + "/admin/dashboard");
          await expect(page).toHaveURL(/\/student\/dashboard/);
          await page.goto(origin + "/student/explore");
          const firstShift = await page.locator('.swipe-card h2').textContent();
          await page.getByRole('button', { name: 'Pass shift', exact: true }).click();
          await expect(page.locator('.swipe-card h2')).not.toHaveText(firstShift!);
          await page.getByRole('button', { name: 'Undo recent pass', exact: true }).click();
          await expect(page.locator('.swipe-card h2')).toHaveText(firstShift!);
          await page.getByRole('button', { name: 'Save current shift', exact: true }).click();
          await expect(page.getByRole('status').filter({ hasText: 'Shift saved for later' })).toBeVisible();
          await page.locator('.swipe-card').focus();
          await page.locator('.swipe-card').press('ArrowRight');
          await expect(page.getByRole('status').filter({ hasText: 'Application sent.' })).toBeVisible();
          await page.goto(origin + "/student/applications");
          await expect(page.getByRole('heading', { name: firstShift!, exact: true })).toBeVisible();
          await page.goto(origin + "/student/portfolio");
          await page.getByRole('button', { name: 'Add a project' }).click();
          await page.getByLabel('Project title').fill('QA browser-created project');
          await page.getByLabel('Description', { exact: true }).fill('A project created through the actual browser form.');
          await page.getByLabel('Project URL (optional)').fill('https://example.com/browser-project');
          await page.getByRole('button', { name: 'Save project', exact: true }).click();
          await expect(page.getByRole('heading', { name: 'QA browser-created project' })).toBeVisible();
          await page.reload();
          await expect(page.getByRole('heading', { name: 'QA browser-created project' })).toBeVisible();
          await page.getByRole('button', { name: 'Delete QA browser-created project' }).click();
          await page.getByRole('button', { name: 'Delete project', exact: true }).click();
          await expect(page.getByRole('heading', { name: 'QA browser-created project' })).toHaveCount(0);
          await page.goto(origin + "/student/schedule");
          await page.getByRole('button', { name: 'Add time block' }).click();
          await page.getByLabel('Block type').selectOption('personal');
          await page.getByLabel('Class or block name').fill('QA browser time block');
          await page.getByLabel('Day of week').selectOption('0');
          await page.getByLabel('Start', { exact: true }).fill('03:00');
          await page.getByLabel('End', { exact: true }).fill('04:00');
          await page.getByRole('button', { name: 'Save time block' }).click();
          await expect(page.getByRole('button', { name: 'Delete QA browser time block' })).toBeVisible();
          await page.reload();
          await page.getByRole('button', { name: 'Delete QA browser time block' }).click();
          await expect(page.getByRole('button', { name: 'Delete QA browser time block' })).toHaveCount(0);
          await page.goto(origin + "/student/profile");
          await page.getByLabel('A little about you').fill('Verified through the browser profile form.');
          await page.getByRole('button', { name: 'Save my profile' }).click();
          await expect(page.getByRole('status').filter({ hasText: 'Your profile is up to date' })).toBeVisible();
          await page.reload();
          await expect(page.getByLabel('A little about you')).toHaveValue('Verified through the browser profile form.');
          await page.goto(origin + "/student/chat");
          await page.getByLabel('Message your shift team').fill('QA message sent through the browser.');
          await page.getByRole('button', { name: 'Send message' }).click();
          await expect(page.getByRole('log', { name: 'Message history' }).getByText('QA message sent through the browser.', { exact: true })).toBeVisible();
          await page.reload();
          await expect(page.getByRole('log', { name: 'Message history' }).getByText('QA message sent through the browser.', { exact: true })).toBeVisible();
          await page.goto(origin + "/student/wallet");
          await page.getByRole('button', { name: 'Simulate withdrawal', exact: true }).click();
          await page.getByRole('dialog').getByRole('spinbutton').fill('10');
          await page.getByRole('dialog').getByRole('button', { name: 'Simulate withdrawal', exact: true }).click();
          await expect(page.locator('.wallet-balance')).toHaveText('₹1,015');
          expect((await (await worker.get('/api/state')).json()).wallet.balancePaise).toBe(101500);
        }
        if (role === 'business') {
          await page.goto(origin + "/business/shifts/new");
          await page.getByLabel('Shift title').fill('QA browser-published opportunity');
          await page.getByLabel('Category', { exact: true }).selectOption('Media');
          await page.getByLabel('What will the worker do?').fill('A supervised photography shift published through the browser form.');
          await page.getByRole('button', { name: 'Photography', exact: true }).click();
          await page.getByLabel('Venue & neighbourhood').fill('QA public venue in Jaipur');
          await page.getByRole('checkbox', { name: /I confirm this is lawful/ }).check();
          await page.getByRole('button', { name: 'Publish opportunity' }).click();
          await expect(page.getByRole('heading', { name: 'Your opportunity is live.' })).toBeVisible();
          expect((await (await employer.get('/api/state')).json()).shifts.some((s: {title:string}) => s.title === 'QA browser-published opportunity')).toBe(true);
        }
        if (role !== 'student') {
          await page.goto(`${origin}/${role}/finance`);
          await page.getByLabel('Average worker payout (₹)').fill('1000');
          await page.getByLabel('Platform commission (%)').fill('12');
          await page.getByLabel('Variable cost per shift (₹)').fill('20');
          await page.getByLabel('Monthly fixed expenses (₹)').fill('10000');
          await expect(page.locator('.break-even-number strong')).toHaveText('100');
        }
        expect(errors, `${role} browser runtime errors`).toEqual([]);
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(`${origin}/${role}/dashboard`);
        await expect(page.locator('h1')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Open navigation' })).toBeVisible();
        await page.getByRole('button', { name: 'Open navigation' }).click();
        await page.getByRole('button', { name: 'Close navigation' }).click();
        await expect(page.getByRole('button', { name: 'Dismiss navigation' })).toHaveCount(0);
        const widths = await page.evaluate(() => ({ viewport: window.innerWidth, content: document.documentElement.scrollWidth }));
        expect(widths.content).toBeLessThanOrEqual(widths.viewport + 2);
      } finally { await context.close(); }
    }
  });
  await test.step('delete private samples and sign out', async () => {
    await ok(worker, `portfolio/${projectId}/delete`);
    await ok(worker, `portfolio/${fileProjectId}/delete`);
    await ok(worker, 'auth/logout');
    expect((await worker.get('/api/state')).status()).toBe(401);
  });
});
