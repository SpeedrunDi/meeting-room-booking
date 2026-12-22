import {
  findConflicts,
  isPastStart,
  MIN_DURATION,
  TIME_STEP,
  WORKDAY_END,
  WORKDAY_START,
} from '../domain/booking-rules';
import { formatTime } from '../domain/time';
import type { Booking, BookingSlot, TimeRange } from '../domain/types';

/**
 * Время для «чужой» брони: она корректна сама по себе, пересекает запрошенное
 * и не задевает существующие (включая правимую на её текущем месте).
 * Достаточно окон минимальной длины: внутри любого более длинного подходящего есть такое же.
 */
export function pickForeignSlot(
  requested: BookingSlot,
  bookings: readonly Booking[],
  now: Date,
): TimeRange | null {
  const { date } = requested;
  for (let from = WORKDAY_START; from + MIN_DURATION <= WORKDAY_END; from += TIME_STEP) {
    const slot = { date, start: formatTime(from), end: formatTime(from + MIN_DURATION) };
    if (
      slot.start < requested.end &&
      requested.start < slot.end &&
      !isPastStart(date, from, now) &&
      findConflicts(slot, bookings).length === 0
    ) {
      return { start: slot.start, end: slot.end };
    }
  }
  return null;
}
