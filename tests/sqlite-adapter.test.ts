import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { NodeSqliteAdapter } from '../lib/database/sqlite-adapter';

const directory = mkdtempSync(path.join(tmpdir(), 'tindearn-adapter-'));
const filename = path.join(directory, 'test.db');
const db = new PrismaClient({ adapter: new NodeSqliteAdapter(filename) });
beforeAll(() => {
  const sqlite = new DatabaseSync(filename);
  for (const name of readdirSync('prisma/migrations').filter(n => /^\d/.test(n)).sort()) sqlite.exec(readFileSync(path.join('prisma/migrations',name,'migration.sql'),'utf8'));
  sqlite.close();
});
afterAll(async () => {
  await db.$disconnect();
  if (path.dirname(directory) !== path.resolve(tmpdir()) || !path.basename(directory).startsWith('tindearn-adapter-')) throw new Error('Unexpected temporary test directory.');
  rmSync(directory, { recursive: true, force: true });
});

describe('Prisma with Node SQLite', () => {
  it('round-trips dates, booleans, JSON, nullable values and compound IDs', async () => {
    const created = await db.user.create({ data: { id: 'adapter-user', name: 'QA Student', email: 'qa@example.test', mobile: '9000000000', passwordHash: 'test-only', role: 'STUDENT', isDemo: true,
      student: { create: { eligibleAdult: true, preferences: ['Media','Events'] } }, wallet: { create: {} },
    }, include: { student: true } });
    expect(created.isDemo).toBe(true);
    expect(created.createdAt).toBeInstanceOf(Date);
    expect(created.student?.preferences).toEqual(['Media','Events']);
    expect(created.student?.college).toBeNull();
    const skill = await db.skill.create({ data: { name: 'QA skill', category: 'Media' } });
    await db.userSkill.create({ data: { userId: created.id, skillId: skill.id } });
    expect((await db.userSkill.findUnique({ where: { userId_skillId: { userId: created.id, skillId: skill.id } }, include: { skill: true } }))?.skill.name).toBe('QA skill');
  });
  it('enforces unique and foreign key constraints with Prisma errors', async () => {
    await expect(db.user.create({ data: { name: 'Duplicate', email: 'qa@example.test', mobile: '9000000000', passwordHash: 'test-only', role: 'STUDENT' } })).rejects.toMatchObject({ code: 'P2002' });
    await expect(db.userSkill.create({ data: { userId: 'absent', skillId: 'absent' } })).rejects.toMatchObject({ code: 'P2003' });
  });
  it('rolls back failed interactive transactions', async () => {
    await expect(db.$transaction(async tx => {
      await tx.wallet.update({ where: { userId: 'adapter-user' }, data: { balancePaise: { increment: 10000 } } });
      throw new Error('Intentional rollback');
    })).rejects.toThrow('Intentional rollback');
    expect((await db.wallet.findUniqueOrThrow({ where: { userId: 'adapter-user' } })).balancePaise).toBe(0);
  });
  it('isolates ordinary reads from partially completed interactive transactions', async () => {
    let began!: () => void;
    const started = new Promise<void>(resolve => { began = resolve; });
    const transaction = db.$transaction(async tx => {
      await tx.wallet.update({ where: { userId: 'adapter-user' }, data: { balancePaise: { increment: 100 } } });
      began();
      await new Promise(resolve => setTimeout(resolve, 30));
      await tx.wallet.update({ where: { userId: 'adapter-user' }, data: { balancePaise: { increment: 100 } } });
    });
    await started;
    const [, observer] = await Promise.all([transaction, db.wallet.findUniqueOrThrow({ where: { userId: 'adapter-user' } })]);
    expect(observer.balancePaise).toBe(200);
  });
  it('rolls back a conditional debit if a subsequent ledger write fails', async () => {
    await expect(db.$transaction(async tx => {
      const debit = await tx.wallet.updateMany({ where: { userId: 'adapter-user', balancePaise: { gte: 100 } }, data: { balancePaise: { decrement: 100 } } });
      expect(debit.count).toBe(1);
      await tx.ledgerTransaction.create({ data: { walletId: 'absent', type: 'WITHDRAWAL', amountPaise: -100, idempotencyKey: 'test-rollback', reference: 'QA', description: 'Invalid fixture' } });
    })).rejects.toMatchObject({ code: 'P2003' });
    expect((await db.wallet.findUniqueOrThrow({ where: { userId: 'adapter-user' } })).balancePaise).toBe(200);
  });
  it('prevents mutation and deletion of financial history', async () => {
    const wallet = await db.wallet.findUniqueOrThrow({ where: { userId: 'adapter-user' } });
    const ledger = await db.ledgerTransaction.create({ data: { walletId: wallet.id, type: 'EMPLOYER_FUNDING', amountPaise: 200, idempotencyKey: 'immutable-test', reference: 'QA', description: 'Synthetic test credit' } });
    await expect(db.ledgerTransaction.update({ where: { id: ledger.id }, data: { amountPaise: 999 } })).rejects.toThrow('Ledger history is immutable');
    await expect(db.ledgerTransaction.delete({ where: { id: ledger.id } })).rejects.toThrow('Ledger history is immutable');
    expect((await db.ledgerTransaction.findUniqueOrThrow({ where: { id: ledger.id } })).amountPaise).toBe(200);
  });
});
