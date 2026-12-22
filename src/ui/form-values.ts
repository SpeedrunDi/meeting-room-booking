import type { Resolver } from 'react-hook-form';
import { findConflicts, validateCreate, validateUpdate, getStatus } from '../domain/booking-rules';
import type { TimeOption } from '../domain/slots';
import { parseTime } from '../domain/time';
import type { Booking, BookingDraft, ValidationError } from '../domain/types';
import { conflictSummary } from './submit-errors';

export interface FormValues {
  start: string;
  end: string;
  title: string;
  /** Не поле ввода: сюда resolver кладёт ошибку всей формы. */
  form?: string;
}

export const EMPTY_VALUES: FormValues = { start: '', end: '', title: '' };

export const toFormValues = ({ start, end, title = '' }: Booking): FormValues => ({
  start,
  end,
  title,
});

/** У идущей брони начало и название берутся из сохранённой: менять их нельзя. */
export function toDraft(
  values: FormValues,
  date: string,
  editing: Booking | undefined,
  now: Date,
): BookingDraft {
  const { start, end, title } =
    editing && getStatus(editing, now) === 'ongoing'
      ? { ...toFormValues(editing), end: values.end }
      : values;
  return { date, start, end, title };
}

export function createResolver(
  date: string,
  bookings: readonly Booking[],
  editing: Booking | undefined,
): Resolver<FormValues> {
  return (values) => {
    // Свежее время на момент отправки, а не то, с которым нарисована форма.
    const now = new Date();
    const draft = toDraft(values, date, editing, now);
    const errors: ValidationError[] = editing
      ? validateUpdate(editing, draft, now)
      : validateCreate(draft, now);
    const conflicts = errors.length === 0 ? findConflicts(draft, bookings, editing?.id) : [];

    if (errors.length === 0 && conflicts.length === 0) return { values, errors: {} };

    const result: Partial<Record<keyof FormValues, { type: string; message: string }>> = {};
    if (conflicts.length > 0) {
      const message = `${conflictSummary(conflicts)}. Выберите другое время`;
      result.form = { type: 'BUSY', message };
    }
    for (const { code, field, message } of errors) {
      const name = field === 'date' ? 'form' : field;
      const empty = code === 'INVALID_TIME' && (name === 'start' || name === 'end') && !draft[name];
      result[name] ??= { type: code, message: empty ? 'Укажите время' : message };
    }
    return { values: {}, errors: result };
  };
}

/**
 * Поля для PATCH: только отличающиеся от base. Остальное мог поменять кто-то другой,
 * и затирать это нельзя. Пустое название — это ''.
 */
export function changedFields(draft: BookingDraft, base: FormValues): Partial<BookingDraft> {
  const changes: Partial<BookingDraft> = {};
  for (const name of ['start', 'end', 'title'] as const) {
    const value = draft[name] ?? '';
    if (value !== base[name]) changes[name] = value;
  }
  return changes;
}

/** Конец после смены начала: прежний, если годится по длительности, иначе ближайший доступный. */
export function pickEnd(end: string, options: TimeOption[]): string {
  if (options.some((option) => option.value === end)) return end;
  const available = options.filter((option) => option.disabledReason === null);
  const target = parseTime(end) ?? 0;
  const distance = (option: TimeOption) => Math.abs((parseTime(option.value) ?? 0) - target);
  const [nearest] = (available.length > 0 ? available : options).toSorted(
    (a, b) => distance(a) - distance(b),
  );
  return nearest?.value ?? '';
}
