import 'dotenv/config';
import { db } from '../lib/database/db';
import { seed } from '../prisma/seed';
import { rm } from 'node:fs/promises';
import path from 'node:path';
if (process.env.DEMO_MODE !== 'true' || process.env.NODE_ENV === 'production') throw new Error('Demo reset requires local DEMO_MODE=true.');
if (!process.argv.includes('--confirm-demo-reset')) {
  throw new Error('Reset refused without explicit confirmation. Stop the server, back up prisma/dev.db and private-uploads, then run npm run demo:reset -- --confirm-demo-reset to reset fictional demo data. Ordinary records are preserved; mixed demo/ordinary history causes a safe refusal.');
}
try {
  // Only fictional demo records are reset. Registered accounts and their data stay intact.
  const users = await db.user.findMany({ where: { isDemo: true }, select: { id: true } });
  const ids = users.map(u => u.id);
  const mixed = await db.application.count({ where: { userId: { notIn: ids }, shift: { isDemo: true } } });
  const otherMix = await db.application.count({ where: { userId: { in: ids }, shift: { isDemo: false } } });
  const [ordinarySaved,ordinaryPassed,ordinaryReports]=await Promise.all([
    db.savedShift.count({where:{userId:{notIn:ids},shift:{isDemo:true}}}),
    db.passedShift.count({where:{userId:{notIn:ids},shift:{isDemo:true}}}),
    db.report.count({where:{userId:{notIn:ids},OR:[{shift:{isDemo:true}},{conversation:{application:{userId:{in:ids}}}},{subjectUserId:{in:ids}}]}})
  ]);
  if(ordinarySaved||ordinaryPassed||ordinaryReports)throw new Error('Demo reset refused: non-demo related records reference demonstration data. Preserve or resolve those records first.');
  if (mixed || otherMix) throw new Error('Demo records have non-demo participants. Reset refused to preserve their history.');
  const uploads = await db.portfolioItem.findMany({ where: { userId: { in: ids }, storageKey: { not: null } }, select: { storageKey: true } });
  await db.$transaction(async tx => {
    // Maintenance is limited to fictional accounts and is atomic. Other writes
    // cannot enter while the guard is temporarily disabled in this transaction.
    await tx.$executeRawUnsafe('DROP TRIGGER ledger_no_delete');
    const applications = { application: { userId: { in: ids } } };
    await tx.rating.deleteMany({ where: { OR: [{ authorId: { in: ids } }, { subjectId: { in: ids } }] } });
    await tx.dispute.deleteMany({ where: applications });
    await tx.report.deleteMany({ where: { OR: [{ userId: { in: ids } }, { shift: { isDemo: true } }, { conversation: applications }] } });
    await tx.message.deleteMany({ where: { conversation: applications } });
    await tx.conversation.deleteMany({ where: applications });
    await tx.checkIn.deleteMany({ where: applications }); await tx.shiftOtp.deleteMany({ where: applications }); await tx.shiftSession.deleteMany({ where: applications });
    await tx.application.deleteMany({ where: { userId: { in: ids } } });
    await tx.ledgerTransaction.deleteMany({ where: { wallet: { userId: { in: ids } } } });
    await tx.withdrawal.deleteMany({ where: { wallet: { userId: { in: ids } } } });
    await tx.wallet.deleteMany({ where: { userId: { in: ids } } });
    await tx.shift.deleteMany({ where: { isDemo: true } });
    await tx.auditLog.deleteMany({ where: { actorId: { in: ids } } });
    await tx.operatingExpense.deleteMany({ where: { actorId: { in: ids } } });
    await tx.operatingExpense.deleteMany({ where: { actorId: { in: ids } } });
    await tx.user.deleteMany({ where: { id: { in: ids } } });
    await tx.$executeRawUnsafe("CREATE TRIGGER ledger_no_delete BEFORE DELETE ON LedgerTransaction BEGIN SELECT RAISE(ABORT, 'Ledger history is immutable'); END");
  });
  for (const file of uploads) if (file.storageKey) await rm(path.join(process.cwd(), 'private-uploads', file.storageKey), { force: true });
  await seed();
} finally { await db.$disconnect(); }
