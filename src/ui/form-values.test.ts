import { describe, expect, it } from 'vitest';
import type { BookingDraft } from '../domain/types';
import { changedFields, type FormValues } from './form-values';

const base: FormValues = { start: '10:00', end: '11:00', title: 'Демо' };
const draft: BookingDraft = { date: '2026-12-22', ...base };

describe('поля для PATCH', () => {
  it.each<[string, Partial<BookingDraft>, Partial<BookingDraft>]>([
    ['ничего не меняли', {}, {}],
    ['только конец', { end: '11:30' }, { end: '11:30' }],
    ['начало и конец', { start: '09:00', end: '09:30' }, { start: '09:00', end: '09:30' }],
    ['название убрано', { title: '' }, { title: '' }],
    ['название отсутствует', { title: undefined }, { title: '' }],
  ])('%s', (_name, change, expected) => {
    expect(changedFields({ ...draft, ...change }, base)).toEqual(expected);
  });

  it('дата не отправляется', () => {
    expect(changedFields({ ...draft, date: '2026-12-23' }, base)).toEqual({});
  });
});
