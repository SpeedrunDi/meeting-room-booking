import { describe, expect, it } from 'vitest';
import { findConflicts, getStatus, validateCreate } from '../domain/booking-rules';
import { createSeedBookings } from './seed';

const at = (hours: number, minutes: number) => new Date(2026, 11, 22, hours, minutes);
const times = Array.from({ length: 24 * 4 }, (_, index) => at(0, index * 15 + 7));

describe('начальные брони', () => {
  it('в любое время суток соответствуют правилам и не пересекаются', () => {
    for (const now of times) {
      const bookings = createSeedBookings(now);
      for (const booking of bookings) {
        // Проверяем правила без «прошлого»: берём момент задолго до всех броней.
        expect(validateCreate(booking, new Date(2026, 0, 1))).toEqual([]);
        expect(findConflicts(booking, bookings, booking.id)).toEqual([]);
      }
      expect(new Set(bookings.map((booking) => booking.date)).size).toBe(3);
    }
  });

  it('в рабочее время есть идущая сейчас бронь', () => {
    for (const now of times.filter((time) => time.getHours() >= 9 && time.getHours() < 18)) {
      const statuses = createSeedBookings(now).map((booking) => getStatus(booking, now));
      expect(statuses).toContain('ongoing');
    }
  });
});
