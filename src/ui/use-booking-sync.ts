import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { UseFormGetValues, UseFormSetValue } from 'react-hook-form';
import { isPastStart } from '../domain/booking-rules';
import { parseTime } from '../domain/time';
import type { Booking } from '../domain/types';
import { changedFields, toFormValues, type FormValues } from './form-values';

interface Options {
  date: string;
  /** Снимок или свежая версия правимой брони; нет у новой. */
  booking?: Booking;
  missing: boolean;
  lost: boolean;
  ongoing: boolean;
  defaultValues: FormValues;
  /** Текущие значения начала и названия: по ним виден откат идущей брони. */
  start: string;
  title: string;
  getValues: UseFormGetValues<FormValues>;
  setValue: UseFormSetValue<FormValues>;
  onValuesChange: (values: FormValues, base: FormValues) => void;
}

/** Держит поля формы в согласии с бронью, которая может измениться, начаться или пропасть. */
export function useBookingSync(options: Options) {
  const { date, missing, lost, ongoing, getValues, setValue, onValuesChange } = options;
  const fresh = options.booking ? toFormValues(options.booking) : options.defaultValues;
  const { start: savedStart, end: savedEnd, title: savedTitle } = fresh;
  // Значения, какими они были бы без правок пользователя.
  const base = useRef(options.defaultValues);

  // Нетронутые поля следуют за свежей бронью: видно то же, что сольёт сервер при PATCH.
  useLayoutEffect(() => {
    // Пропавшую бронь не с чем сверять: остался только старый снимок.
    if (missing) return;
    const next = { start: savedStart, end: savedEnd, title: savedTitle };
    for (const name of ['start', 'end', 'title'] as const) {
      if (getValues(name) === base.current[name]) setValue(name, next[name]);
    }
    base.current = next;
    onValuesChange(getValues(), next);
  }, [missing, savedStart, savedEnd, savedTitle, getValues, setValue, onValuesChange]);

  // Бронь началась во время правки: введённые начало и название возвращаются к сохранённым.
  const [editedLocked, setEditedLocked] = useState(false);
  const [reverted, setReverted] = useState(false);
  const differs = options.start !== savedStart || options.title !== savedTitle;
  if (ongoing && editedLocked && differs && !reverted) setReverted(true);
  useLayoutEffect(() => {
    if (!reverted) return;
    setValue('start', savedStart);
    setValue('title', savedTitle);
    onValuesChange(getValues(), base.current);
  }, [reverted, savedStart, savedTitle, setValue, getValues, onValuesChange]);

  // Заменить удалённую бронь на прошедшее время нельзя: время выбирают заново.
  useEffect(() => {
    const from = parseTime(getValues('start'));
    if (!lost || from === null || !isPastStart(date, from, new Date())) return;
    setValue('start', '');
    setValue('end', '');
  }, [lost, date, getValues, setValue]);

  return {
    reverted,
    /** Пользователь сам менял начало или название. */
    markLockedEdit: () => setEditedLocked(true),
    reportValues: () => onValuesChange(getValues(), base.current),
    changedSince: (draft: Parameters<typeof changedFields>[0]) =>
      changedFields(draft, base.current),
  };
}
