import { describe, expect, it } from 'vitest';
import { registrationSchema, loginSchema, portfolioSchema, shiftSchema } from '../lib/validation/schemas';
const registration = { name: 'QA Student', email: 'STUDENT@example.test', password: 'Secure-QA!2026', role: 'STUDENT', mobile: '9000000000', eligibleAdult: true };
describe('authentication and submitted content validation', () => {
  it('normalizes identity and denies privileged self-registration', () => {
    expect(registrationSchema.parse(registration).email).toBe('student@example.test');
    expect(registrationSchema.safeParse({ ...registration, role: 'ADMIN' }).success).toBe(false);
    expect(registrationSchema.safeParse({ ...registration, eligibleAdult: false }).success).toBe(false);
    expect(registrationSchema.safeParse({ ...registration, role: 'BUSINESS' }).success).toBe(false);
  });
  it('prevents Unicode passwords from being silently truncated by bcrypt', () => {
    expect(registrationSchema.safeParse({ ...registration, password: 'a'.repeat(70) + 'é' }).success).toBe(true);
    expect(registrationSchema.safeParse({ ...registration, password: 'a'.repeat(71) + 'é' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: registration.email, password: 'a'.repeat(71) + 'é' }).success).toBe(false);
  });
  it('rejects executable and local project URLs', () => {
    const project = { title: 'QA Project', description: 'A test sample.', category: 'Media' };
    for (const url of ['javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,hello']) expect(portfolioSchema.safeParse({ ...project, url }).success).toBe(false);
    expect(portfolioSchema.safeParse({ ...project, url: 'https://example.com/project' }).success).toBe(true);
  });
  it('rejects shifts with invalid time windows, asymmetric coordinates or empty skill requirements', () => {
    const now = Date.now();
    const shift = { title: 'QA Event Crew', description: 'A supervised event preparation shift.', category: 'Events', venue: 'QA Jaipur public venue', baseRatePaise: 20000, capacity: 1, surge: false, skills: ['skill'], safety: 'Supervised safe public venue.', startsAt: new Date(now + 86400000).toISOString(), endsAt: new Date(now + 86400000 + 10800000).toISOString(), deadline: new Date(now + 43200000).toISOString() };
    expect(shiftSchema.safeParse(shift).success).toBe(true);
    expect(shiftSchema.safeParse({ ...shift, latitude: 26.9124 }).success).toBe(false);
    expect(shiftSchema.safeParse({ ...shift, skills: [] }).success).toBe(false);
    expect(shiftSchema.safeParse({ ...shift, startsAt: new Date(now - 1000).toISOString() }).success).toBe(false);
    expect(shiftSchema.safeParse({ ...shift, endsAt: new Date(now + 86400000 + 13 * 3600000).toISOString() }).success).toBe(false);
  });
});
