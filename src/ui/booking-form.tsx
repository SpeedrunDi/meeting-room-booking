import { useEffect, useRef, useState } from 'react';
import { useController, useForm } from 'react-hook-form';
import { useCreateBooking, useUpdateBooking } from '../api/hooks';
import { getStatus } from '../domain/booking-rules';
import { getEndOptions, getStartOptions } from '../domain/slots';
import type { Booking } from '../domain/types';
import styles from './booking-form.module.css';
import { createResolver, pickEnd, toDraft, type FormValues } from './form-values';
import { formatRange } from './format';
import { TimeSelect } from './time-select';

export interface BookingFormProps {
  date: string;
  now: Date;
  bookings: Booking[];
  loading: boolean;
  editing?: Booking;
  defaultValues: FormValues;
  focusOnOpen: boolean;
  onValuesChange: (values: FormValues) => void;
  onSaved: (message: string) => void;
  onCancel: () => void;
}

export function BookingForm(props: BookingFormProps) {
  const { date, now, bookings, loading, editing, onValuesChange } = props;
  const status = editing && getStatus(editing, now);
  const ongoing = status === 'ongoing';

  const { control, register, handleSubmit, getValues, setValue, clearErrors, formState } =
    useForm<FormValues>({
      defaultValues: props.defaultValues,
      resolver: createResolver(date, bookings, editing),
      // Ошибки пересчитываются при отправке, а при любой правке просто убираются.
      reValidateMode: 'onSubmit',
    });
  const { field: startField } = useController({ control, name: 'start' });
  const { field: endField } = useController({ control, name: 'end' });
  const { errors, isSubmitting } = formState;

  const [submitError, setSubmitError] = useState('');
  const sending = useRef(false);
  const create = useCreateBooking();
  const update = useUpdateBooking();

  const startRef = useRef<HTMLSelectElement | null>(null);
  const endRef = useRef<HTMLSelectElement | null>(null);
  const { focusOnOpen } = props;
  useEffect(() => {
    if (!focusOnOpen) return;
    const target = startRef.current?.disabled ? endRef.current : startRef.current;
    target?.focus();
  }, [focusOnOpen]);

  if (status === 'finished') {
    return (
      <>
        <p>Бронь завершена: доступен только просмотр.</p>
        <button type="button" onClick={props.onCancel}>
          Закрыть
        </button>
      </>
    );
  }

  const context = { date, bookings, now, editing };
  const start = ongoing ? editing!.start : startField.value;
  const startOptions = getStartOptions(context);
  const endOptions = getEndOptions(start, context);

  const changed = () => {
    clearErrors();
    setSubmitError('');
    onValuesChange(getValues());
  };

  const changeStart = (value: string) => {
    startField.onChange(value);
    setValue('end', pickEnd(getValues('end'), getEndOptions(value, context)));
    changed();
  };

  const save = async (values: FormValues) => {
    // Ref, а не только disabled: повторная отправка не должна пройти до перерисовки.
    if (sending.current) return;
    sending.current = true;
    setSubmitError('');
    const draft = toDraft(values, date, editing, new Date());
    try {
      if (editing) {
        const changes = ongoing ? { end: draft.end } : draft;
        await update.mutateAsync({ id: editing.id, date, changes });
        props.onSaved(`Изменения сохранены: ${formatRange(draft)}`);
      } else {
        await create.mutateAsync(draft);
        props.onSaved(`Бронь создана: ${formatRange(draft)}`);
      }
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Не удалось сохранить бронь');
    } finally {
      sending.current = false;
    }
  };

  const formError = errors.form?.message ?? submitError;

  return (
    <form className={styles.form} noValidate onSubmit={(event) => void handleSubmit(save)(event)}>
      {ongoing && <p>Бронь уже идёт: можно изменить только время окончания.</p>}
      {formError && <p role="alert">{formError}</p>}
      <div className={styles.times}>
        <TimeSelect
          label="Начало"
          ref={(node) => {
            startRef.current = node;
            startField.ref(node);
          }}
          value={start}
          options={startOptions}
          disabled={ongoing}
          error={errors.start?.message}
          onChange={changeStart}
        />
        <TimeSelect
          label="Конец"
          ref={(node) => {
            endRef.current = node;
            endField.ref(node);
          }}
          value={endField.value}
          options={endOptions}
          disabled={start === ''}
          error={errors.end?.message}
          onChange={(value) => {
            endField.onChange(value);
            changed();
          }}
        />
      </div>
      <label className={styles.field}>
        Название (необязательно)
        {ongoing ? (
          <input key="locked" value={editing!.title ?? ''} readOnly />
        ) : (
          <input key="title" autoComplete="off" {...register('title', { onChange: changed })} />
        )}
      </label>
      {errors.title && <p className={styles.error}>{errors.title.message}</p>}
      <div className={styles.actions}>
        <button type="submit" data-variant="primary" disabled={isSubmitting || loading}>
          {isSubmitting ? 'Сохраняем…' : editing ? 'Сохранить' : 'Забронировать'}
        </button>
        {editing && (
          <button type="button" onClick={props.onCancel}>
            Отменить правку
          </button>
        )}
      </div>
    </form>
  );
}
