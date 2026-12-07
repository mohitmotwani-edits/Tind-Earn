import { afterAll, describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';

const directory = mkdtempSync(path.join(tmpdir(), 'tindearn-scripts-'));
const filename = path.join(directory, 'scripts.db');
function run(args: string[]) {
  return spawnSync(process.execPath, args, { encoding: 'utf8', env: { ...process.env, DATABASE_URL: 'file:' + filename, DEMO_MODE: 'true', NODE_ENV: 'test' }, windowsHide: true, timeout: 30000 });
}
function succeed(args: string[]) {
  const result = run(args);
  expect(result.status, result.stdout + result.stderr).toBe(0);
}
afterAll(() => {
  if (path.dirname(directory) !== path.resolve(tmpdir()) || !path.basename(directory).startsWith('tindearn-scripts-')) throw new Error('Unexpected temporary script-test directory.');
  rmSync(directory, { recursive: true, force: true });
});
describe('database command scripts on an isolated SQLite file', () => {
  it('applies migrations repeatedly and seeds without duplicate funding', () => {
    succeed(['scripts/migrate.mjs']);
    succeed(['scripts/migrate.mjs']);
    succeed(['scripts/run-ts.mjs', 'prisma/seed.ts']);
    succeed(['scripts/run-ts.mjs', 'prisma/seed.ts']);
    const db = new DatabaseSync(filename);
    try {
      expect(db.prepare('SELECT count(*) AS count FROM User').get()?.count).toBe(3);
      expect(Number(db.prepare('SELECT count(*) AS count FROM Shift').get()?.count)).toBeGreaterThanOrEqual(16);
      expect(db.prepare('SELECT count(*) AS count FROM Skill').get()?.count).toBe(36);
      expect(db.prepare('SELECT balancePaise FROM Wallet WHERE userId=?').get('demo-student')?.balancePaise).toBe(345000);
      expect(db.prepare('SELECT count(*) AS count FROM LedgerTransaction').get()?.count).toBe(2);
      expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
      const row = db.prepare('SELECT name, checksum FROM _tindearn_migrations LIMIT 1').get()!;
      db.prepare('UPDATE _tindearn_migrations SET checksum=? WHERE name=?').run('tampered-checksum', row.name as string);
      const rejected = run(['scripts/migrate.mjs']);
      expect(rejected.status).not.toBe(0);
      expect(rejected.stderr).toContain('Applied migration was modified');
      db.prepare('UPDATE _tindearn_migrations SET checksum=? WHERE name=?').run(row.checksum as string, row.name as string);
    } finally { db.close(); }
  }, 30000);
  it('resets fictional demo records while preserving registered users and ledger guards', () => {
    const db = new DatabaseSync(filename);
    db.prepare('INSERT INTO User(id,name,email,mobile,passwordHash,role,isDemo,updatedAt) VALUES(?,?,?,?,?,?,?,?)').run('ordinary-user','Ordinary QA','ordinary@example.test','9000000099','test-only','STUDENT',0,new Date().toISOString());
    db.close();
    const unconfirmed = run(['scripts/run-ts.mjs', 'scripts/reset-demo.ts']);
    expect(unconfirmed.status).not.toBe(0);
    expect(unconfirmed.stderr).toContain('explicit confirmation');
    const mixed=new DatabaseSync(filename);
    const listing=mixed.prepare('SELECT id FROM Shift WHERE isDemo=1 LIMIT 1').get()!.id as string;
    mixed.prepare('INSERT INTO SavedShift(userId,shiftId) VALUES(?,?)').run('ordinary-user',listing);mixed.close();
    const mixedReset=run(['scripts/run-ts.mjs','scripts/reset-demo.ts','--confirm-demo-reset']);
    expect(mixedReset.status).not.toBe(0);expect(mixedReset.stderr).toContain('non-demo related records');
    const preserve=new DatabaseSync(filename);expect(preserve.prepare('SELECT count(*) count FROM SavedShift WHERE userId=?').get('ordinary-user')?.count).toBe(1);
    preserve.prepare('DELETE FROM SavedShift WHERE userId=?').run('ordinary-user');preserve.close();
    succeed(['scripts/run-ts.mjs', 'scripts/reset-demo.ts', '--confirm-demo-reset']);
    const verify = new DatabaseSync(filename);
    try {
      expect(verify.prepare('SELECT name FROM User WHERE id=?').get('ordinary-user')?.name).toBe('Ordinary QA');
      expect(verify.prepare('SELECT count(*) AS count FROM User').get()?.count).toBe(4);
      expect(verify.prepare('SELECT balancePaise FROM Wallet WHERE userId=?').get('demo-student')?.balancePaise).toBe(345000);
      expect(() => verify.prepare('UPDATE LedgerTransaction SET description=?').run('corrupt')).toThrow('Ledger history is immutable');
      expect(() => verify.prepare('DELETE FROM LedgerTransaction').run()).toThrow('Ledger history is immutable');
      expect(verify.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    } finally { verify.close(); }
  }, 30000);
});
