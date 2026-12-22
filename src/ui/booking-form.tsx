import { useRef, useState, type RefObject } from 'react';
import { useController, useForm, useWatch } from 'react-hook-form';
import { useCreateBooking, useUpdateBooking } from '../api/hooks';
import { getStatus, isPastStart } from '../domain/booking-rules';
import { getEndOptions, getStartOptions } from '../domain/slots';
import { parseTime } from '../domain/time';
import type { Booking } from '../domain/types';
import styles from './booking-form.module.css';
import { FormMessages } from './form-messages';
import { createResolver, pickEnd, toDraft, type FormValues } from './form-values';
import { formatRange } from './format';
import { describeSubmitError, isNotFound } from './submit-errors';
import { TimeSelect } from './time-select';
import { useBookingSync } from './use-booking-sync';
import { useFocusRescue } from './use-focus-rescue';
import { useFormFocus } from './use-form-focus';

export interface BookingFormProps {
  date: string;
  now: Date;
  bookings: Booking[];
  loading: boolean;
  listFailed: boolean;
  editing?: Booking;
  /** Правимой брони больше нет в списке. */
  missing: boolean;
  defaultValues: FormValues;
  focusOnOpen: boolean;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onValuesChange: (values: FormValues, base: FormValues) => void;
  onSavingChange: (saving: boolean) => void;
  /** Любая новая отправка, даже не прошедшая проверку полей. */
  onSubmitAttempt: () => void;
  onSaved: (message: string) => void;
  onCancel: () => void;
}

export function BookingForm({ headingRef, ...props }: BookingFormProps) {
  const { date, now, bookings, loading, defaultValues, onValuesChange } = props;
  const [failure, setFailure] = useState<{ error: unknown } | null>(null);
  const [notFound, setNotFound] = useState(false);

  // Удалённую бронь править нечего: форма превращается в создание новой.
  // Во время запроса об этом не сообщаем: ответ 404 придёт следом за обновлением списка.
  const [requesting, setRequesting] = useState(false);
  const lost = props.editing !== undefined && (notFound || (props.missing && !requesting));
  const editing = lost ? undefined : props.editing;
  const status = editing && getStatus(editing, now);
  const ongoing = status === 'ongoing';

  const { control, register, handleSubmit, getValues, setValue, clearErrors, formState } =
    useForm<FormValues>({
      defaultValues,
      resolver: createResolver(date, bookings, editing),
      // Ошибки пересчитываются при отправке, а при любой правке просто убираются.
      reValidateMode: 'onSubmit',
      shouldFocusError: false,
    });
  const { field: startField } = useController({ control, name: 'start' });
  const { field: endField } = useController({ control, name: 'end' });
  const title = useWatch({ control, name: 'title' });
  const { errors, isSubmitting, submitCount } = formState;

  const sync = useBookingSync({
    date,
    booking: props.editing,
    missing: props.missing,
    lost,
    ongoing,
    defaultValues,
    start: startField.value,
    title,
    getValues,
    setValue,
    onValuesChange,
  });
  const create = useCreateBooking();
  const update = useUpdateBooking();
  const sending = useRef(false);
  const { formRef, startRef, endRef } = useFormFocus(props.focusOnOpen, submitCount);

  // Поле может стать disabled при перерисовке одной только формы: FormPanel этого не увидит.
  const focusRescue = useFocusRescue(headingRef);

  if (status === 'finished') {
    return (
      <div className={styles.form}>
        <p>Бронь завершена: доступен только просмотр.</p>
        <button type="button" onClick={props.onCancel}>
          Закрыть
        </button>
      </div>
    );
  }

  const titleField = register('title');
  const context = { date, bookings, now, editing };
  const start = ongoing ? editing!.start : startField.value;
  const startOptions = getStartOptions(context);
  const endOptions = getEndOptions(start, context);

  const changed = () => {
    clearErrors();
    setFailure(null);
    sync.reportValues();
  };

  const changeStart = (value: string) => {
    startField.onChange(value);
    sync.markLockedEdit();
    setValue('end', pickEnd(getValues('end'), getEndOptions(value, context)));
    changed();
  };

  const save = async (values: FormValues) => {
    setFailure(null);
    setRequesting(true);
    props.onSavingChange(true);
    const draft = toDraft(values, date, editing, new Date());
    try {
      if (editing) {
        const changes = sync.changedSince(draft);
        // Время берём из ответа: нетронутое в черновике могло измениться на сервере.
        const saved = await update.mutateAsync({ id: editing.id, date, changes });
        props.onSaved(`Изменения сохранены: ${formatRange(saved)}`);
      } else {
        const saved = await create.mutateAsync(draft);
        props.onSaved(`Бронь создана: ${formatRange(saved)}`);
      }
    } catch (error) {
      if (editing && isNotFound(error)) setNotFound(true);
      else setFailure({ error });
    } finally {
      setRequesting(false);
      props.onSavingChange(false);
    }
  };

  const described =
    failure &&
    describeSubmitError(failure.error, {
      editing: editing !== undefined,
      listFailed: props.listFailed,
    });
  const fieldErrors = {
    start: errors.start?.message ?? described?.fieldErrors.start,
    end: errors.end?.message ?? described?.fieldErrors.end,
    title: errors.title?.message ?? described?.fieldErrors.title,
  };
  const formError = errors.form?.message ?? described?.formError;
  const hasFieldErrors = Object.values(fieldErrors).some(Boolean);
  const timeCleared =
    lost && startField.value === '' && isPastStart(date, parseTime(props.editing?.start ?? '') ?? 0, now);
  const unavailable = isSubmitting || loading;

  return (
    <form
      ref={formRef}
      className={styles.form}
      noValidate
      {...focusRescue}
      onSubmit={(event) => {
        event.preventDefault();
        // Ref, а не только isSubmitting: повтор не должен пройти до перерисовки.
        if (sending.current || loading) return;
        props.onSubmitAttempt();
        sending.current = true;
        void handleSubmit(save)(event).finally(() => {
          sending.current = false;
        });
      }}
    >
      <FormMessages
        lost={lost}
        lostOnSubmit={notFound}
        timeCleared={timeCleared}
        ongoing={ongoing}
        reverted={sync.reverted}
        formError={formError}
        hasFieldErrors={hasFieldErrors}
      />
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
          error={fieldErrors.start}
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
          error={fieldErrors.end}
          onChange={(value) => {
            endField.onChange(value);
            changed();
          }}
        />
      </div>
      <div className={styles.field}>
        <label htmlFor="booking-title">Название (необязательно)</label>
        <input
          id="booking-title"
          autoComplete="off"
          readOnly={ongoing || isSubmitting}
          aria-invalid={fieldErrors.title ? true : undefined}
          aria-describedby={fieldErrors.title ? 'booking-title-error' : undefined}
          {...titleField}
          onChange={(event) => {
            void titleField.onChange(event);
            sync.markLockedEdit();
            changed();
          }}
        />
        {fieldErrors.title && (
          <p id="booking-title-error" className={styles.error}>
            {fieldErrors.title}
          </p>
        )}
      </div>
      <div className={styles.actions}>
        {/* aria-disabled, а не disabled: кнопка не теряет фокус на время отправки. */}
        <button type="submit" data-variant="primary" aria-disabled={unavailable}>
          {isSubmitting
            ? 'Сохраняем…'
            : lost
              ? 'Сохранить как новую бронь'
              : editing
                ? 'Сохранить'
                : 'Забронировать'}
        </button>
        {props.editing && (
          <button
            type="button"
            aria-disabled={isSubmitting}
            onClick={() => {
              if (!isSubmitting) props.onCancel();
            }}
          >
            Отменить правку
          </button>
        )}
      </div>
    </form>
  );
}
