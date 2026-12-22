import { describe, expect, it } from 'vitest';
import { getDayTimeline, getEndOptions, getStartOptions, suggestRange, type TimeOption } from './slots';
import type { Booking } from './types';

const TODAY = '2026-12-22';
const TOMORROW = '2026-12-23';
const YESTERDAY = '2026-12-21';

const at = (hours: number, minutes: number, seconds = 0) =>
  new Date(2026, 11, 22, hours, minutes, seconds);

const booking = (start: string, end: string, date = TODAY, id = 'a'): Booking => ({
  id,
  date,
  start,
  end,
});

const available = (options: TimeOption[]) =>
  options.filter((option) => option.disabledReason === null).map((option) => option.value);

const reason = (options: TimeOption[], value: string) =>
  options.find((option) => option.value === value)?.disabledReason;

describe('варианты начала', () => {
  it('все слоты с 09:00 до 17:30 с шагом 15 минут', () => {
    const options = getStartOptions({ date: TOMORROW, bookings: [], now: at(12, 0) });
    expect(options).toHaveLength(35);
    expect(options[0]).toEqual({ value: '09:00', disabledReason: null });
    expect(options.at(-1)).toEqual({ value: '17:30', disabledReason: null });
  });

  it.each([
    ['сегодня после 17:30', TODAY, at(17, 30, 1), []],
    ['сегодня ровно в 17:30', TODAY, at(17, 30), ['17:30']],
    ['вчера: только просмотр', YESTERDAY, at(8, 0), []],
  ])('%s', (_name, date, now, expected) => {
    expect(available(getStartOptions({ date, bookings: [], now }))).toEqual(expected);
  });

  it.each([
    ['09:00', 'past'],
    ['12:00', 'past'],
    ['12:15', null],
    ['13:30', null],
    ['13:45', 'busy'],
    ['14:00', 'busy'],
    ['14:45', 'busy'],
    ['15:00', null],
  ])('сейчас 12:10, занято 14:00–15:00: %s → %s', (value, expected) => {
    const bookings = [booking('14:00', '15:00')];
    const options = getStartOptions({ date: TODAY, bookings, now: at(12, 10) });
    expect(reason(options, value)).toBe(expected);
  });

  it('в свободном промежутке 15 минут начала нет', () => {
    const bookings = [booking('10:00', '11:00'), booking('11:15', '12:00', TODAY, 'b')];
    const options = getStartOptions({ date: TODAY, bookings, now: at(8, 0) });
    expect(reason(options, '11:00')).toBe('busy');
  });

  it('при правке собственное время не занято', () => {
    const editing = booking('14:00', '15:00');
    const options = getStartOptions({ date: TODAY, bookings: [editing], now: at(12, 0), editing });
    expect(reason(options, '14:00')).toBeNull();
  });

  it('у идущей брони начало одно — прежнее', () => {
    const editing = booking('12:00', '13:00');
    const options = getStartOptions({ date: TODAY, bookings: [editing], now: at(12, 10), editing });
    expect(options).toEqual([{ value: '12:00', disabledReason: null }]);
  });

  it('у завершённой брони вариантов нет', () => {
    const editing = booking('10:00', '11:00');
    const context = { date: TODAY, bookings: [editing], now: at(11, 0), editing };
    expect(getStartOptions(context)).toEqual([]);
    expect(getEndOptions('10:00', context)).toEqual([]);
  });
});

describe('варианты конца', () => {
  it('без соседей: от 30 минут до 2 часов', () => {
    const options = getEndOptions('10:00', { date: TOMORROW, bookings: [], now: at(12, 0) });
    expect(available(options)).toEqual([
      '10:30', '10:45', '11:00', '11:15', '11:30', '11:45', '12:00',
    ]);
  });

  it('не выходят за 18:00', () => {
    const options = getEndOptions('17:00', { date: TOMORROW, bookings: [], now: at(12, 0) });
    expect(options.map((option) => option.value)).toEqual(['17:30', '17:45', '18:00']);
  });

  it('начало 10:00, следующая бронь в 11:00', () => {
    const bookings = [booking('11:00', '12:00')];
    const options = getEndOptions('10:00', { date: TODAY, bookings, now: at(8, 0) });
    expect(available(options)).toEqual(['10:30', '10:45', '11:00']);
    expect(reason(options, '11:15')).toBe('busy');
  });

  it('у идущей брони прошедшие концы недоступны', () => {
    const editing = booking('11:00', '12:30');
    const context = { date: TODAY, bookings: [editing], now: at(12, 0), editing };
    const options = getEndOptions('11:00', context);
    expect(reason(options, '12:00')).toBe('past');
    expect(available(options)).toEqual(['12:15', '12:30', '12:45', '13:00']);
  });

  it('для некорректного начала вариантов нет', () => {
    expect(getEndOptions('', { date: TODAY, bookings: [], now: at(8, 0) })).toEqual([]);
  });
});

describe('лента дня', () => {
  it('брони и свободные промежутки по порядку, чужие даты отброшены', () => {
    const first = booking('09:00', '10:00');
    const second = booking('12:00', '13:00', TODAY, 'b');
    const other = booking('10:00', '11:00', TOMORROW, 'c');
    expect(getDayTimeline(TODAY, [second, other, first])).toEqual([
      { kind: 'booking', booking: first },
      { kind: 'free', start: '10:00', end: '12:00' },
      { kind: 'booking', booking: second },
      { kind: 'free', start: '13:00', end: '18:00' },
    ]);
  });

  it('пересекающиеся брони не создают ложный свободный промежуток', () => {
    const outer = booking('10:00', '12:00');
    const inner = booking('10:30', '11:00', TODAY, 'b');
    expect(getDayTimeline(TODAY, [outer, inner]).filter((item) => item.kind === 'free')).toEqual([
      { kind: 'free', start: '09:00', end: '10:00' },
      { kind: 'free', start: '12:00', end: '18:00' },
    ]);
  });

  it('пустой день — один свободный промежуток', () => {
    expect(getDayTimeline(TODAY, [])).toEqual([{ kind: 'free', start: '09:00', end: '18:00' }]);
  });
});

describe('время по клику на свободный промежуток', () => {
  it.each<[string, string, string, string, Date, { start: string; end: string } | null]>([
    ['сейчас 12:10, свободно с 12:00', TODAY, '12:00', '18:00', at(12, 10), { start: '12:15', end: '12:45' }],
    ['промежуток длиннее 2 часов', TOMORROW, '09:00', '18:00', at(12, 0), { start: '09:00', end: '09:30' }],
    ['ровно 30 минут', TOMORROW, '10:00', '10:30', at(12, 0), { start: '10:00', end: '10:30' }],
    ['короче 30 минут', TOMORROW, '10:00', '10:15', at(12, 0), null],
    ['остаток меньше 30 минут', TODAY, '12:00', '12:30', at(12, 10), null],
    ['прошедший день', YESTERDAY, '09:00', '18:00', at(8, 0), null],
  ])('%s', (_name, date, start, end, now, expected) => {
    expect(suggestRange({ start, end }, date, now)).toEqual(expected);
  });
});
