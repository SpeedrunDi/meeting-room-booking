import { useCallback, useRef, useState } from 'react';
import type { Booking } from '../domain/types';
import { EMPTY_VALUES, type FormValues } from './form-values';

/** Сеанс формы: смена key — единственный способ сбросить введённые значения. */
export interface Session {
  key: number;
  editing?: Booking;
  defaults: FormValues;
  focusOnOpen: boolean;
}

export const emptySession = (key: number): Session => ({
  key,
  defaults: EMPTY_VALUES,
  focusOnOpen: false,
});

export function useFormSession() {
  const [session, setSession] = useState<Session>(() => emptySession(0));
  const typed = useRef<{ key: number; values: FormValues }>(null);

  const typedValues = () =>
    typed.current?.key === session.key ? typed.current.values : session.defaults;

  const rememberValues = useCallback(
    (values: FormValues) => {
      typed.current = { key: session.key, values: { ...values } };
    },
    [session.key],
  );

  const isDirtyEdit = () => {
    const values = typedValues();
    return (
      session.editing !== undefined &&
      (values.start !== session.defaults.start ||
        values.end !== session.defaults.end ||
        values.title !== session.defaults.title)
    );
  };

  return {
    session,
    rememberValues,
    isDirtyEdit,
    // Название новой брони переживает выбор другого времени и даты.
    keptTitle: () => (session.editing ? '' : typedValues().title),
    open: (next: Omit<Session, 'key'>) => setSession({ ...next, key: session.key + 1 }),
    /** Закрывает правку этой брони, даже если вызвано после await. */
    closeEditing: (id: string) =>
      setSession((current) =>
        current.editing?.id === id ? emptySession(current.key + 1) : current,
      ),
  };
}
