import { describe, expect, it } from 'vitest';
import { formatTime, isValidDate, parseTime, toLocalDate, toMoment } from './time';

describe('местное время (Asia/Bishkek)', () => {
  it('тесты действительно идут в UTC+6', () => {
    expect(new Date('2026-01-01T00:00:00Z').getTimezoneOffset()).toBe(-360);
  });

  it('в 00:30 по Бишкеку «сегодня» берётся по местному времени, а не по UTC', () => {
    const now = new Date('2026-12-21T18:30:00Z');
    expect(toLocalDate(now)).toBe('2026-12-22');
    expect(now.toISOString().slice(0, 10)).toBe('2026-12-21');
  });

  it('toMoment строит местный момент', () => {
    expect(toMoment('2026-12-22', 30).toISOString()).toBe('2026-12-21T18:30:00.000Z');
  });
});

describe('разбор времени и даты', () => {
  it.each([
    ['00:00', 0],
    ['09:00', 540],
    ['17:45', 1065],
    ['23:59', 1439],
  ])('%s переводится в минуты и обратно', (text, minutes) => {
    expect(parseTime(text)).toBe(minutes);
    expect(formatTime(minutes)).toBe(text);
  });

  it.each(['24:00', '9:00', '12:60', '12:00:00', ' 12:00', '', 'abc'])(
    'строка времени «%s» отвергается',
    (text) => {
      expect(parseTime(text)).toBeNull();
    },
  );

  it.each([-1, 1440, 1.5])('минуты %s не форматируются', (minutes) => {
    expect(() => formatTime(minutes)).toThrow(RangeError);
  });

  it.each([
    ['2026-12-22', true],
    ['2028-02-29', true],
    ['2026-02-29', false],
    ['2026-02-30', false],
    ['2026-13-01', false],
    ['2026-1-01', false],
    ['22.12.2026', false],
    ['', false],
  ])('дата «%s» допустима: %s', (text, valid) => {
    expect(isValidDate(text)).toBe(valid);
  });
});
