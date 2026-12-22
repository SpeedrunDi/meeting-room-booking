import { toLocalDate, toMoment } from '../domain/time';
import type { TimeRange } from '../domain/types';

const longDate = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

export const formatLongDate = (date: string) => longDate.format(toMoment(date, 0));

export const formatRange = ({ start, end }: TimeRange) => `${start}–${end}`;

export function addDays(date: string, days: number): string {
  const moment = toMoment(date, 0);
  moment.setDate(moment.getDate() + days);
  return toLocalDate(moment);
}
