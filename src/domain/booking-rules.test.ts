import { describe, expect, it } from 'vitest';
import {
  findConflicts,
  getStatus,
  validateCreate,
  validateDelete,
  validateUpdate,
} from './booking-rules';
import type { Booking, BookingDraft, ValidationCode, ValidationError } from './types';

const TODAY = '2026-12-22';
const TOMORROW = '2026-12-23';
const YESTERDAY = '2026-12-21';

const at = (hours: number, minutes: number, seconds = 0, ms = 0) =>
  new Date(2026, 11, 22, hours, minutes, seconds, ms);

const draft = (start: string, end: string, date = TOMORROW): BookingDraft => ({ date, start, end });

const booking = (start: string, end: string, date = TODAY, id = 'a'): Booking => ({
  id,
  date,
  start,
  end,
});

const codes = (errors: ValidationError[]): ValidationCode[] => errors.map((error) => error.code);

describe('создание: время в пределах рабочего дня и правил', () => {
  it.each<[string, string, string, ValidationCode[]]>([
    ['начало рабочего дня', '09:00', '09:30', []],
    ['конец рабочего дня', '17:30', '18:00', []],
    ['начало раньше 09:00', '08:45', '09:30', ['OUTSIDE_WORKDAY']],
    ['конец позже 18:00', '17:45', '18:15', ['OUTSIDE_WORKDAY']],
    ['начало равно концу', '10:00', '10:00', ['END_NOT_AFTER_START']],
    ['начало позже конца', '11:00', '10:00', ['END_NOT_AFTER_START']],
    ['15 минут', '10:00', '10:15', ['TOO_SHORT']],
    ['30 минут', '10:00', '10:30', []],
    ['120 минут', '10:00', '12:00', []],
    ['135 минут', '10:00', '12:15', ['TOO_LONG']],
    ['не кратно 15 минутам', '10:10', '11:00', ['NOT_ON_STEP']],
    ['24:00 вместо конца', '17:00', '24:00', ['INVALID_TIME']],
  ])('%s: %s–%s', (_name, start, end, expected) => {
    expect(codes(validateCreate(draft(start, end), at(12, 0)))).toEqual(expected);
  });

  it('несуществующая дата отвергается', () => {
    const errors = validateCreate(draft('10:00', '11:00', '2026-02-30'), at(12, 0));
    expect(errors).toMatchObject([{ code: 'INVALID_DATE', field: 'date' }]);
  });

  it('ошибка содержит код, поле и русское сообщение', () => {
    expect(validateCreate(draft('10:00', '12:15'), at(12, 0))).toEqual([
      { code: 'TOO_LONG', field: 'end', message: 'Максимальная длительность — 2 часа' },
    ]);
  });

  it('без title создавать можно', () => {
    expect(validateCreate({ date: TOMORROW, start: '10:00', end: '11:00' }, at(12, 0))).toEqual([]);
  });
});

describe('создание: прошедшее время', () => {
  it.each<[string, Date, BookingDraft, ValidationCode[]]>([
    ['сейчас 12:15:00, начало 12:15', at(12, 15), draft('12:15', '13:00', TODAY), []],
    ['миллисекунды отбрасываются', at(12, 15, 0, 999), draft('12:15', '13:00', TODAY), []],
    ['сейчас 12:15:30, начало 12:15', at(12, 15, 30), draft('12:15', '13:00', TODAY), ['IN_PAST']],
    ['ровно 17:30:00, начало 17:30', at(17, 30), draft('17:30', '18:00', TODAY), []],
    ['вчерашняя дата', at(8, 0), draft('10:00', '11:00', YESTERDAY), ['IN_PAST']],
    ['завтрашняя дата', at(17, 45), draft('09:00', '10:00', TOMORROW), []],
  ])('%s', (_name, now, value, expected) => {
    expect(codes(validateCreate(value, now))).toEqual(expected);
  });

  it.each([
    [TODAY, 'start'],
    [YESTERDAY, 'date'],
  ])('для даты %s ошибка относится к полю %s', (date, field) => {
    expect(validateCreate(draft('10:00', '11:00', date), at(12, 0))).toMatchObject([{ field }]);
  });
});

describe('пересечения', () => {
  const existing = [booking('10:00', '12:00', TOMORROW)];

  it.each([
    ['касание слева', '09:00', '10:00', false],
    ['касание справа', '12:00', '13:00', false],
    ['частичное слева', '09:30', '10:30', true],
    ['частичное справа', '11:30', '12:30', true],
    ['вложенное', '10:30', '11:30', true],
    ['охватывающее', '09:30', '12:30', true],
    ['точное совпадение', '10:00', '12:00', true],
  ])('%s: %s–%s', (_name, start, end, conflict) => {
    expect(findConflicts(draft(start, end), existing)).toEqual(conflict ? existing : []);
  });

  it('те же часы в другую дату не конфликтуют', () => {
    expect(findConflicts(draft('10:00', '12:00', TODAY), existing)).toEqual([]);
  });

  it('правка без изменения времени не конфликтует с собой', () => {
    expect(findConflicts(draft('10:00', '12:00'), existing, 'a')).toEqual([]);
  });

  it('правка с заходом на соседнюю бронь даёт конфликт', () => {
    const neighbour = booking('12:00', '13:00', TOMORROW, 'b');
    const all = [...existing, neighbour];
    expect(findConflicts(draft('10:00', '12:15'), all, 'a')).toEqual([neighbour]);
  });
});

describe('статус брони', () => {
  it.each([
    ['до начала', at(11, 59, 59), 'upcoming'],
    ['начало равно now', at(12, 0), 'ongoing'],
    ['перед концом', at(12, 59, 59), 'ongoing'],
    ['конец равен now', at(13, 0), 'finished'],
    ['после конца', at(14, 0), 'finished'],
  ])('%s', (_name, now, expected) => {
    expect(getStatus(booking('12:00', '13:00'), now)).toBe(expected);
  });
});

describe('правка предстоящей брони', () => {
  const original = booking('14:00', '15:00');
  const now = at(12, 10);

  it.each<[string, Partial<BookingDraft>, ValidationCode[]]>([
    ['без изменений', {}, []],
    ['новое время и название', { start: '15:00', end: '16:00', title: 'Демо' }, []],
    ['перенос в прошлое', { start: '11:00', end: '12:00' }, ['IN_PAST']],
    ['другая дата', { date: TOMORROW }, ['DATE_LOCKED']],
    ['слишком короткая', { end: '14:15' }, ['TOO_SHORT']],
  ])('%s', (_name, change, expected) => {
    expect(codes(validateUpdate(original, { ...original, ...change }, now))).toEqual(expected);
  });
});

describe('правка идущей брони', () => {
  const now = at(12, 10);

  it.each<[string, Booking, Partial<BookingDraft>, ValidationCode[]]>([
    ['конец 12:15 меньше 30 минут', booking('12:00', '13:00'), { end: '12:15' }, ['TOO_SHORT']],
    ['конец 12:30', booking('12:00', '13:00'), { end: '12:30' }, []],
    ['конец 14:00', booking('12:00', '13:00'), { end: '14:00' }, []],
    ['конец 14:15', booking('12:00', '13:00'), { end: '14:15' }, ['TOO_LONG']],
    ['конец в прошлом', booking('11:00', '13:00'), { end: '12:00' }, ['END_IN_PAST']],
    ['конец позже 18:00', booking('12:00', '13:00'), { end: '18:15' }, ['OUTSIDE_WORKDAY', 'TOO_LONG']],
    ['другое начало', booking('12:00', '13:00'), { start: '12:15' }, ['START_LOCKED']],
    ['другое название', booking('12:00', '13:00'), { title: 'Новое' }, ['TITLE_LOCKED']],
    ['пустое название вместо отсутствующего', booking('12:00', '13:00'), { title: '' }, []],
    ['другая дата', booking('12:00', '13:00'), { date: TOMORROW }, ['DATE_LOCKED']],
  ])('%s', (_name, original, change, expected) => {
    expect(codes(validateUpdate(original, { ...original, ...change }, now))).toEqual(expected);
  });

  it('новый конец должен быть строго позже now', () => {
    const original = booking('11:00', '13:00');
    const next = { ...original, end: '12:00' };
    expect(codes(validateUpdate(original, next, at(12, 0)))).toEqual(['END_IN_PAST']);
  });
});

describe('завершённая бронь и удаление', () => {
  const now = at(13, 0);

  it('конец равен now: менять нельзя', () => {
    const original = booking('12:00', '13:00');
    expect(validateUpdate(original, { ...original, end: '14:00' }, now)).toMatchObject([
      { code: 'BOOKING_FINISHED', field: 'form' },
    ]);
  });

  it.each<[string, Booking, ValidationCode[]]>([
    ['предстоящую можно', booking('14:00', '15:00'), []],
    ['идущую можно', booking('12:30', '14:00'), []],
    ['с началом ровно сейчас можно', booking('13:00', '14:00'), []],
    ['завершённую нельзя', booking('12:00', '13:00'), ['BOOKING_FINISHED']],
  ])('удалить %s', (_name, value, expected) => {
    expect(codes(validateDelete(value, now))).toEqual(expected);
  });
});
