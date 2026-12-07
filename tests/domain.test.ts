import { describe, it, expect } from 'vitest';
import { scheduleConflict, bookingConflict, haversineMetres } from '../lib/scheduling/engine';
import { calculateEarnings, hourlyRate, platformFee, financialPlan } from '../lib/payments/calculations';
import { matchScore, readiness } from '../lib/matching/engine';

describe('Schedule Clash Guard in Asia/Kolkata', () => {
  const shift = { startsAt: '2026-12-08T13:30:00+05:30', endsAt: '2026-12-08T16:00:00+05:30' };
  it('blocks overlapping classes and allows touching boundaries', () => {
    expect(scheduleConflict(shift, [{ day: 2, startMinute: 540, endMinute: 840 }])).toBe(true);
    expect(scheduleConflict({ ...shift, startsAt: '2026-12-08T14:00:00+05:30' }, [{ day: 2, startMinute: 540, endMinute: 840 }])).toBe(false);
  });
  it('detects overnight blocks from the previous day', () => {
    expect(scheduleConflict({ startsAt: '2026-12-08T00:30:00+05:30', endsAt: '2026-12-08T02:00:00+05:30' }, [{ day: 1, startMinute: 1380, endMinute: 60 }])).toBe(true);
  });
  it('handles Sunday to Monday rollover and week-long intervals', () => {
    expect(scheduleConflict({ startsAt: '2026-12-14T00:30:00+05:30', endsAt: '2026-12-14T01:00:00+05:30' }, [{ day: 0, startMinute: 1380, endMinute: 60 }])).toBe(true);
    expect(scheduleConflict({ startsAt: '2026-12-07T00:00:00+05:30', endsAt: '2026-12-15T00:00:00+05:30' }, [{ day: 4, startMinute: 600, endMinute: 700 }])).toBe(true);
  });
  it('rejects invalid intervals', () => {
    expect(() => scheduleConflict({ startsAt: 'invalid', endsAt: 'invalid' }, [])).toThrow();
  });
  it('blocks confirmed double bookings regardless of guard preference', () => {
    expect(bookingConflict(shift, [{ startsAt: '2026-12-08T15:00:00+05:30', endsAt: '2026-12-08T17:00:00+05:30' }])).toBe(true);
    expect(bookingConflict(shift, [{ startsAt: '2026-12-08T16:00:00+05:30', endsAt: '2026-12-08T17:00:00+05:30' }])).toBe(false);
  });
  it('calculates venue distance in metres', () => {
    expect(haversineMetres(26.9124, 75.7873, 26.9124, 75.7873)).toBe(0);
    expect(haversineMetres(26.9124, 75.7873, 26.9134, 75.7873)).toBeCloseTo(111.195, 2);
  });
});

describe('simulated money uses integer paise', () => {
  it('applies the surge rate once', () => {
    expect(hourlyRate(25000, true)).toBe(37500);
    expect(hourlyRate(25000, false)).toBe(25000);
  });
  it('prorates actual time and caps earnings at agreed duration', () => {
    expect(calculateEarnings(1800, 25000, 10800)).toBe(12500);
    expect(calculateEarnings(20000, 25000, 10800)).toBe(75000);
    expect(calculateEarnings(1, 25000, 10800)).toBe(7);
    expect(() => calculateEarnings(-1, 25000, 10800)).toThrow();
  });
  it('computes employer commission and meaningful break-even', () => {
    expect(platformFee(75000, 1000)).toBe(7500);
    expect(financialPlan()).toMatchObject({ breakEven: 900, profit: 5000 });
    expect(financialPlan(600, 0, 10)).toMatchObject({ breakEven: null });
  });
});

describe('transparent matching', () => {
  it('implements every readiness threshold exactly', () => {
    expect([0,1,2,3,4,5,10].map(readiness)).toEqual([58,87,90,93,96,99,99]);
  });
  it('awards exact skill, schedule, city and category matches', () => {
    const result = matchScore({ userSkills: ['photo'], requiredSkills: ['photo'], conflict: false, city: 'Jaipur', shiftCity: 'Jaipur', preferences: ['Media'], category: 'Media' });
    expect(result.score).toBe(100);
    expect(result.reason).toContain('Fits your timetable');
  });
  it('renormalizes unknown preferences instead of penalizing them', () => {
    expect(matchScore({ userSkills: ['photo'], requiredSkills: ['photo'], conflict: false, shiftCity: 'Jaipur', preferences: [], category: 'Media' }).score).toBe(100);
    expect(readiness(0)).toBeLessThan(readiness(1));
  });
});

describe('required academic boundary examples',()=>{
  const blocks=[{day:2,startMinute:540,endMinute:840},{day:2,startMinute:1080,endMinute:1140}];
  it.each([
    ['10:00','13:00',true],['16:00','17:00',false],['14:00','16:00',false],['17:30','18:30',true]
  ])('checks %s–%s against multiple weekly blocks',(start,end,conflict)=>{
    expect(scheduleConflict({startsAt:`2026-12-08T${start}:00+05:30`,endsAt:`2026-12-08T${end}:00+05:30`},blocks)).toBe(conflict);
  });
});
