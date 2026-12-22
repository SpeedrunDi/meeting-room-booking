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

/** Что сейчас в форме (values) и что в ней было бы без правок пользователя (base). */
interface Typed {
  key: number;
  values: FormValues;
  base: FormValues;
}

export function useFormSession() {
  const [session, setSession] = useState<Session>(() => emptySession(0));
  const typed = useRef<Typed>(null);

  const typedIn = (target: Session): Typed =>
    typed.current?.key === target.key
      ? typed.current
      : { key: target.key, values: target.defaults, base: target.defaults };

  const rememberValues = useCallback(
    (values: FormValues, base: FormValues) => {
      typed.current = { key: session.key, values: { ...values }, base };
    },
    [session.key],
  );

  const isDirtyEdit = () => {
    const { values, base } = typedIn(session);
    return (
      session.editing !== undefined &&
      (values.start !== base.start || values.end !== base.end || values.title !== base.title)
    );
  };

  /**
   * Всё берётся из текущего сеанса внутри setSession: вызов может прийти из диалога,
   * открытого до того, как сеанс сменился. keptTitle — название новой брони, которое
   * переживает выбор другого времени и даты.
   */
  const open = (next: (keptTitle: string) => Omit<Session, 'key'>) =>
    setSession((current) => {
      const keptTitle = current.editing ? '' : typedIn(current).values.title;
      return { ...next(keptTitle), key: current.key + 1 };
    });

  return {
    session,
    rememberValues,
    isDirtyEdit,
    open,
    /** Закрывает правку этой брони, даже если вызвано после await. */
    closeEditing: (id: string) =>
      setSession((current) =>
        current.editing?.id === id ? emptySession(current.key + 1) : current,
      ),
  };
}
