export type Block = { day: number; startMinute: number; endMinute: number };
export type Interval = { startsAt: Date | string; endsAt: Date | string };
export function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number) { return aStart < bEnd && aEnd > bStart; }
const OFFSET = 330 * 60_000;
/** Expand weekly blocks on Kolkata calendar dates, including previous-day overnight blocks. */
export function scheduleConflict(shift: Interval, blocks: Block[]) {
  const start = new Date(shift.startsAt).getTime(), end = new Date(shift.endsAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) throw new Error('Invalid shift interval');
  const local = new Date(start + OFFSET);
  const firstDay = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - 86_400_000;
  for (let day = firstDay; day < end + OFFSET; day += 86_400_000) {
    const weekday = new Date(day).getUTCDay();
    for (const block of blocks.filter(b => b.day === weekday)) {
      const bs = day - OFFSET + block.startMinute * 60_000;
      const be = day - OFFSET + block.endMinute * 60_000 + (block.endMinute <= block.startMinute ? 86_400_000 : 0);
      if (overlaps(start,end,bs,be)) return true;
    }
  }
  return false;
}
export function bookingConflict(shift: Interval, bookings: Interval[]) {
  return bookings.some(b => overlaps(+new Date(shift.startsAt),+new Date(shift.endsAt),+new Date(b.startsAt),+new Date(b.endsAt)));
}
export function haversineMetres(lat1: number, lon1: number, lat2: number, lon2: number) {
  const rad = (n: number) => n*Math.PI/180;
  const a = Math.sin(rad(lat2-lat1)/2)**2 + Math.cos(rad(lat1))*Math.cos(rad(lat2))*Math.sin(rad(lon2-lon1)/2)**2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
}
