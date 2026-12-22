import { TIME_STEP, WORKDAY_END, WORKDAY_START } from '../domain/booking-rules';
import { formatTime, toLocalDate } from '../domain/time';
import type { Booking } from '../domain/types';

type Entry = [start: number, end: number, title?: string];

const hm = (hours: number, minutes = 0) => hours * 60 + minutes;

function todayEntries(now: Date): Entry[] {
  const fixed: Entry[] = [
    [hm(9), hm(10), 'Планёрка'],
    [hm(11), hm(12, 30), 'Интервью'],
    [hm(14), hm(15)],
    [hm(16), hm(16, 45), 'Ретро'],
  ];
  const current = hm(now.getHours(), now.getMinutes());
  if (current < WORKDAY_START || current >= WORKDAY_END) return fixed;

  // Бронь, идущая прямо сейчас, вытесняет те, с которыми пересекается.
  const rounded = Math.floor(current / TIME_STEP) * TIME_STEP;
  const start = Math.min(Math.max(rounded - TIME_STEP, WORKDAY_START), WORKDAY_END - 60);
  const ongoing: Entry = [start, start + 60, 'Синхронизация команды'];
  const rest = fixed.filter(([from, to]) => to <= start || from >= start + 60);
  return [ongoing, ...rest];
}

/** Начальные брони относительно сегодняшней даты. */
export function createSeedBookings(now: Date): Booking[] {
  const day = (offset: number) =>
    toLocalDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset));
  const build = (name: string, offset: number, entries: Entry[]): Booking[] =>
    entries.map(([start, end, title], index) => ({
      id: `seed-${name}-${index + 1}`,
      date: day(offset),
      start: formatTime(start),
      end: formatTime(end),
      ...(title && { title }),
    }));

  return [
    ...build('yesterday', -1, [
      [hm(10), hm(11), 'Демо для заказчика'],
      [hm(15), hm(16, 30)],
    ]),
    ...build('today', 0, todayEntries(now)),
    ...build('tomorrow', 1, [
      [hm(10), hm(11, 30), 'Планирование спринта'],
      [hm(13), hm(14), 'Дизайн-ревью'],
    ]),
  ];
}
