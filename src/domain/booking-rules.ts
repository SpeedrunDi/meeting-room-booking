import { isValidDate, parseTime, toLocalDate, toMoment } from './time';
import type {
  Booking,
  BookingDraft,
  BookingSlot,
  BookingStatus,
  ValidationCode,
  ValidationError,
} from './types';

export const WORKDAY_START = 9 * 60;
export const WORKDAY_END = 18 * 60;
export const TIME_STEP = 15;
export const MIN_DURATION = 30;
export const MAX_DURATION = 120;

const MESSAGES: Record<ValidationCode, string> = {
  INVALID_DATE: 'Укажите существующую дату',
  INVALID_TIME: 'Укажите время в формате ЧЧ:ММ',
  OUTSIDE_WORKDAY: 'Время должно быть в пределах рабочего дня: 09:00–18:00',
  END_NOT_AFTER_START: 'Окончание должно быть позже начала',
  NOT_ON_STEP: 'Время должно быть кратно 15 минутам',
  TOO_SHORT: 'Минимальная длительность — 30 минут',
  TOO_LONG: 'Максимальная длительность — 2 часа',
  IN_PAST: 'Нельзя бронировать прошедшее время',
  END_IN_PAST: 'Окончание должно быть позже текущего времени',
  START_LOCKED: 'Бронь уже идёт: начало изменить нельзя',
  TITLE_LOCKED: 'Бронь уже идёт: название изменить нельзя',
  DATE_LOCKED: 'Дату брони изменить нельзя: удалите её и создайте новую',
  BOOKING_FINISHED: 'Бронь завершена: её нельзя изменить или удалить',
};

const error = (code: ValidationCode, field: ValidationError['field']): ValidationError => ({
  code,
  field,
  message: MESSAGES[code],
});

/** Начало, равное now с точностью до секунды, ещё не считается прошедшим. */
export function isPastStart(date: string, minutes: number, now: Date): boolean {
  const wholeSeconds = Math.floor(now.getTime() / 1000) * 1000;
  return toMoment(date, minutes).getTime() < wholeSeconds;
}

export function hasEnded(date: string, minutes: number, now: Date): boolean {
  return toMoment(date, minutes).getTime() <= now.getTime();
}

export function getStatus(booking: BookingSlot, now: Date): BookingStatus {
  // «HH:mm» уже проверены при создании брони, поэтому null здесь невозможен.
  if (hasEnded(booking.date, parseTime(booking.end)!, now)) return 'finished';
  return hasEnded(booking.date, parseTime(booking.start)!, now) ? 'ongoing' : 'upcoming';
}

function checkRange(start: number | null, end: number | null): ValidationError[] {
  const errors: ValidationError[] = [];
  const points = [
    ['start', start],
    ['end', end],
  ] as const;

  for (const [field, minutes] of points) {
    if (minutes === null) {
      errors.push(error('INVALID_TIME', field));
      continue;
    }
    if (minutes < WORKDAY_START || minutes > WORKDAY_END) {
      errors.push(error('OUTSIDE_WORKDAY', field));
    }
    if (minutes % TIME_STEP !== 0) {
      errors.push(error('NOT_ON_STEP', field));
    }
  }

  if (start === null || end === null) return errors;

  if (end <= start) errors.push(error('END_NOT_AFTER_START', 'end'));
  else if (end - start < MIN_DURATION) errors.push(error('TOO_SHORT', 'end'));
  else if (end - start > MAX_DURATION) errors.push(error('TOO_LONG', 'end'));

  return errors;
}

export function validateCreate(draft: BookingDraft, now: Date): ValidationError[] {
  const start = parseTime(draft.start);
  const errors = checkRange(start, parseTime(draft.end));

  if (!isValidDate(draft.date)) {
    return [error('INVALID_DATE', 'date'), ...errors];
  }
  if (draft.date < toLocalDate(now)) {
    errors.push(error('IN_PAST', 'date'));
  } else if (start !== null && isPastStart(draft.date, start, now)) {
    errors.push(error('IN_PAST', 'start'));
  }
  return errors;
}

export function validateUpdate(
  original: Booking,
  next: BookingDraft,
  now: Date,
): ValidationError[] {
  const status = getStatus(original, now);
  if (status === 'finished') return [error('BOOKING_FINISHED', 'form')];

  const errors: ValidationError[] = [];
  if (next.date !== original.date) errors.push(error('DATE_LOCKED', 'date'));

  if (status === 'upcoming') {
    return [...errors, ...validateCreate({ ...next, date: original.date }, now)];
  }

  if (next.start !== original.start) errors.push(error('START_LOCKED', 'start'));
  if ((next.title ?? '') !== (original.title ?? '')) errors.push(error('TITLE_LOCKED', 'title'));

  // Начало идущей брони уже в прошлом, поэтому на «прошлое» проверяется только конец.
  const end = parseTime(next.end);
  errors.push(...checkRange(parseTime(original.start), end));
  if (end !== null && hasEnded(original.date, end, now)) {
    errors.push(error('END_IN_PAST', 'end'));
  }
  return errors;
}

export function validateDelete(booking: Booking, now: Date): ValidationError[] {
  return getStatus(booking, now) === 'finished' ? [error('BOOKING_FINISHED', 'form')] : [];
}

/** Пересечения ищутся отдельно от правил: сервер отвечает 422 раньше, чем 409. */
export function findConflicts(
  slot: BookingSlot,
  bookings: readonly Booking[],
  excludeId?: string,
): Booking[] {
  // Строки «HH:mm» с ведущими нулями сравниваются так же, как время.
  return bookings.filter(
    (other) =>
      other.id !== excludeId &&
      other.date === slot.date &&
      slot.start < other.end &&
      other.start < slot.end,
  );
}
