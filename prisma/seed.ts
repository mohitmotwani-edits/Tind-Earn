import 'dotenv/config';
import { db } from '../lib/database/db';
import { hash } from 'bcryptjs';
import { SKILL_GROUPS, CATEGORIES } from '../lib/constants';
export async function seed() {
  try {
    const passwordHash = await hash('TindEarnDemo!2026', 12);
    for (const [category, names] of Object.entries(SKILL_GROUPS)) for (const name of names) await db.skill.upsert({ where: { name }, create: { name, category }, update: {} });
    await db.platformSettings.upsert({ where: { id: 'platform' }, create: { categories: CATEGORIES }, update: {} });
    if(process.env.NODE_ENV==='production'||process.env.DEMO_MODE!=='true'){
      console.log('Skill catalog and platform settings ready. Fictional account seeding is disabled outside local demo mode.');return;
    }
    const skills = await db.skill.findMany();
    const student = await db.user.upsert({ where: { email: 'student@demo.tindearn.local' }, update: {}, create: {
      id: 'demo-student', name: 'Aarav Demo', email: 'student@demo.tindearn.local', mobile: '9000000001', passwordHash, role: 'STUDENT', isDemo: true,
      student: { create: { eligibleAdult: true, avatar: 'AS', college: 'JECRC University', bio: 'Student, storyteller, and weekend creative. Looking for meaningful work that fits around my classes.', city: 'Jaipur', preferences: ['Media', 'Events', 'Design'] } },
      wallet: { create: {} }, skills: { create: skills.filter(s => ['Photography', 'Content Creation', 'Event Coordination', 'Communication', 'Canva'].includes(s.name)).map(s => ({ skillId: s.id })) },
      academics: { create: [1,2,3,4,5].map(day => ({ day, label: 'College classes', startMinute: 540, endMinute: 840 })) },
      portfolio: { create: { title: 'Campus stories — photo series', category: 'Media', description: 'A visual study of student life, campus events and the people behind them.', url: 'https://example.com/campus-stories' } },
    } });
    const business = await db.user.upsert({ where: { email: 'business@demo.tindearn.local' }, update: {}, create: {
      id: 'demo-business', name: 'Meera Demo', email: 'business@demo.tindearn.local', mobile: '9000000002', passwordHash, role: 'BUSINESS', isDemo: true,
      business: { create: { id: 'demo-business-profile', name: 'The Social House', category: 'Events', address: 'C Scheme, Jaipur, Rajasthan', description: 'A creative events studio connecting Jaipur through community, culture and good coffee.', verification: 'REVIEWED' } }, wallet: { create: {} },
    } });
    await db.user.upsert({ where: { email: 'admin@demo.tindearn.local' }, update: {}, create: { id: 'demo-admin', name: 'Platform Admin', email: 'admin@demo.tindearn.local', mobile: '9000000003', passwordHash, role: 'ADMIN', isDemo: true, wallet: { create: {} } } });
    const bp = await db.businessProfile.findUniqueOrThrow({ where: { userId: business.id } });
    const listings = [
      ['Campus event photographer', 'Media', 'Photography', 25000, 3, 'Jawahar Kala Kendra, Jaipur'],
      ['Community event crew', 'Events', 'Event Coordination', 20000, 4, 'The Social House, C Scheme'],
      ['Social media content creator', 'Marketing', 'Content Creation', 30000, 2, 'The Social House, C Scheme'],
      ['Weekend design assistant', 'Design', 'Canva', 27500, 3, 'Civil Lines Creative Studio'],
      ['Guest experience associate', 'Hospitality', 'Customer Service', 18000, 4, 'The Social House, C Scheme'],
      ['Student workshop mentor', 'Education', 'Communication', 22500, 2, 'Malviya Nagar Learning Hub'],
      ['Registration desk assistant', 'Events', 'Registration Desk', 17500, 3, 'Jaipur Exhibition Centre'],
      ['Website quality assistant', 'Technology', 'Web Development', 32500, 2, 'Mansarovar Innovation Hub'],
      ['Video editor', 'Media', 'Video Editing', 30000, 3, 'C Scheme Creative Studio'],
      ['Data entry assistant', 'Administration', 'Data Entry', 15000, 3, 'Tonk Road Demo Office'],
      ['Front desk assistant', 'Hospitality', 'Front Desk', 17500, 3, 'Malviya Nagar Centre'],
      ['Sports event coordinator', 'Sports', 'Sports Coordination', 20000, 3, 'Jawahar Circle Demo Lawn'],
      ['Content writer', 'Marketing', 'Content Writing', 25000, 3, 'Vaishali Nagar Studio'],
      ['Presentation designer', 'Education', 'Presentation Design', 27500, 3, 'Jagatpura Demo Hub'],
      ['Exhibition assistant', 'Events', 'Guest Assistance', 18000, 3, 'Sitapura Demo Hall'],
      ['Retail assistant', 'Hospitality', 'Customer Service', 15000, 3, 'Mansarovar Demo Store'],
    ] as const;
    for (let i = 0; i < listings.length; i++) {
      const [title, category, skillName, baseRatePaise, hours, venue] = listings[i];
      // Relative dates keep a newly seeded investor demo usable in any month.
      const day = new Date(Date.now() + (i + 1) * 86400000);
      const startsAt = new Date(`${day.toISOString().slice(0,10)}T16:00:00+05:30`);
      const surge = i === 6 || i === 8;
      await db.shift.upsert({ where: { id: `demo-shift-${i+1}` }, update: {}, create: {
        id: `demo-shift-${i+1}`, businessId: bp.id, title, category, venue, city: 'Jaipur', latitude: 26.9124, longitude: 75.7873,
        description: 'Join a friendly local team for a practical, paid shift. Bring your curiosity, communicate with your manager, and build real experience alongside your studies. Equipment and a full briefing are provided.',
        startsAt, endsAt: new Date(+startsAt + hours * 3600000), deadline: new Date(+startsAt - 3600000), baseRatePaise, ratePaise: Math.round(baseRatePaise * (surge ? 1.5 : 1)), surge, capacity: i === 0 ? 2 : 4,
        safety: 'Daytime or early evening work. Named on-site supervisor, drinking water, breaks and a safe public venue. No worker fees.', status: 'OPEN', isDemo: true,
        skills: { create: [{ skillId: skills.find(s => s.name === skillName)!.id }] },
      } });
    }
    // Funding is represented in the ledger, so balances can be reconciled.
    for (const [userId, amountPaise] of [[student.id, 345000], [business.id, 5000000]] as const) {
      const wallet = await db.wallet.findUniqueOrThrow({ where: { userId } });
      const idempotencyKey = `seed-funding:${userId}`;
      if (!await db.ledgerTransaction.findUnique({ where: { idempotencyKey } })) await db.$transaction([
        db.wallet.update({ where: { id: wallet.id }, data: { balancePaise: { increment: amountPaise } } }),
        db.ledgerTransaction.create({ data: { walletId: wallet.id, type: 'EMPLOYER_FUNDING', amountPaise, idempotencyKey, reference: 'DEMO-OPENING', description: 'Opening demonstration credit — no real money' } }),
      ]);
    }
    if (!await db.notification.count({ where: { userId: student.id } })) await db.notification.create({ data: { userId: student.id, event: 'WELCOME', title: 'Your next opportunity starts here', body: 'Your demo portfolio is ready. Explore shifts that fit your timetable.', href: '/student/explore' } });
    console.log('Seed ready: student, business and admin @demo.tindearn.local. Demo password: TindEarnDemo!2026');
  } finally { await db.$disconnect(); }
}
if (process.argv[1]?.replaceAll('\\','/').endsWith('/prisma/seed.ts')) seed().catch(error => { console.error(error); process.exitCode = 1; });
