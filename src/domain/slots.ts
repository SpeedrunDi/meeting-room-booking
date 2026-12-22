import {
  findConflicts,
  getStatus,
  hasEnded,
  isPastStart,
  MAX_DURATION,
  MIN_DURATION,
  TIME_STEP,
  WORKDAY_END,
  WORKDAY_START,
} from './booking-rules';
import { formatTime, parseTime } from './time';
import type { Booking, TimeRange } from './types';

export interface SlotContext {
  date: string;
  bookings: readonly Booking[];
  now: Date;
  editing?: Booking;
}

export interface TimeOption {
  value: string;
  disabledReason: 'past' | 'busy' | null;
}

export type TimelineItem =
  | { kind: 'booking'; booking: Booking }
  | ({ kind: 'free' } & TimeRange);

function steps(from: number, to: number): number[] {
  const result: number[] = [];
  for (let minutes = from; minutes <= to; minutes += TIME_STEP) result.push(minutes);
  return result;
}

function isBusy(start: number, end: number, { date, bookings, editing }: SlotContext): boolean {
  const slot = { date, start: formatTime(start), end: formatTime(end) };
  return findConflicts(slot, bookings, editing?.id).length > 0;
}

export function getStartOptions(context: SlotContext): TimeOption[] {
  const { date, now, editing } = context;
  if (editing) {
    const status = getStatus(editing, now);
    if (status === 'finished') return [];
    if (status === 'ongoing') return [{ value: editing.start, disabledReason: null }];
  }

  return steps(WORKDAY_START, WORKDAY_END - MIN_DURATION).map((start) => {
    let disabledReason: TimeOption['disabledReason'] = null;
    if (isPastStart(date, start, now)) disabledReason = 'past';
    else if (isBusy(start, start + MIN_DURATION, context)) disabledReason = 'busy';
    return { value: formatTime(start), disabledReason };
  });
}

export function getEndOptions(start: string, context: SlotContext): TimeOption[] {
  const { date, now, editing } = context;
  const from = parseTime(start);
  if (from === null || (editing && getStatus(editing, now) === 'finished')) return [];

  const to = Math.min(from + MAX_DURATION, WORKDAY_END);
  return steps(from + MIN_DURATION, to).map((end) => {
    let disabledReason: TimeOption['disabledReason'] = null;
    if (hasEnded(date, end, now)) disabledReason = 'past';
    else if (isBusy(from, end, context)) disabledReason = 'busy';
    return { value: formatTime(end), disabledReason };
  });
}

export function getDayTimeline(date: string, bookings: readonly Booking[]): TimelineItem[] {
  const items: TimelineItem[] = [];
  let freeFrom = formatTime(WORKDAY_START);
  const dayEnd = formatTime(WORKDAY_END);
  const addFree = (end: string) => {
    if (freeFrom < end) items.push({ kind: 'free', start: freeFrom, end });
  };

  const ofDay = bookings
    .filter((booking) => booking.date === date)
    .sort((a, b) => a.start.localeCompare(b.start));
  for (const booking of ofDay) {
    addFree(booking.start);
    items.push({ kind: 'booking', booking });
    // Максимум: при пересекающихся бронях от сервера конец не должен уходить назад.
    if (booking.end > freeFrom) freeFrom = booking.end;
  }
  addFree(dayEnd);
  return items;
}

/** Время для формы по клику на свободный промежуток: ближайшее начало и минимальная длительность. */
export function suggestRange(gap: TimeRange, date: string, now: Date): TimeRange | null {
  const from = parseTime(gap.start);
  const to = parseTime(gap.end);
  if (from === null || to === null) return null;

  const start = steps(from, to - MIN_DURATION).find((minutes) => !isPastStart(date, minutes, now));
  return start === undefined
    ? null
    : { start: formatTime(start), end: formatTime(start + MIN_DURATION) };
}
