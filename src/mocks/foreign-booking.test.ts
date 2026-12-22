import { describe, expect, it } from 'vitest';
import type { Booking, TimeRange } from '../domain/types';
import { pickForeignSlot } from './foreign-booking';

const DATE = '2026-12-23';
const NOW = new Date(2026, 11, 22, 12, 0);

const booking = (start: string, end: string): Booking => ({ id: start, date: DATE, start, end });

describe('подбор «чужой» брони', () => {
  it.each<[string, string, string, Booking[], TimeRange | null]>([
    ['новая бронь в пустом дне', '10:00', '11:00', [], { start: '09:45', end: '10:15' }],
    [
      'правка 10:00–11:00 → 10:00–11:15',
      '10:00',
      '11:15',
      [booking('10:00', '11:00')],
      { start: '11:00', end: '11:30' },
    ],
    ['укорачивание: места нет', '10:00', '10:45', [booking('10:00', '11:00')], null],
    [
      'после брони вплотную занято: места нет',
      '10:00',
      '11:15',
      [booking('10:00', '11:00'), booking('11:15', '12:00')],
      null,
    ],
    ['не выходит за 18:00', '17:30', '18:00', [], { start: '17:15', end: '17:45' }],
  ])('%s', (_name, start, end, bookings, expected) => {
    expect(pickForeignSlot({ date: DATE, start, end }, bookings, NOW)).toEqual(expected);
  });

  it('не начинается в прошлом', () => {
    const requested = { date: '2026-12-22', start: '12:15', end: '13:00' };
    const now = new Date(2026, 11, 22, 12, 10);
    expect(pickForeignSlot(requested, [], now)).toEqual({ start: '12:15', end: '12:45' });
  });
});
