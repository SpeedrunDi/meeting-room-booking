import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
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
import { useFocusRescue } from './use-focus-rescue';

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
  onValuesChange: (values: FormValues) => void;
  onSavingChange: (saving: boolean) => void;
  onSaved: (message: string) => void;
  onCancel: () => void;
}

export function BookingForm(props: BookingFormProps) {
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

  // Бронь началась во время правки: введённые начало и название возвращаются к сохранённым.
  const [reverted, setReverted] = useState(false);
  const changedLocked =
    startField.value !== defaultValues.start || title !== defaultValues.title;
  if (ongoing && changedLocked && !reverted) setReverted(true);
  const savedStart = props.editing?.start ?? '';
  const savedTitle = props.editing?.title ?? '';
  useLayoutEffect(() => {
    if (!reverted) return;
    setValue('start', savedStart);
    setValue('title', savedTitle);
    onValuesChange(getValues());
  }, [reverted, savedStart, savedTitle, setValue, getValues, onValuesChange]);

  // Заменить удалённую бронь на прошедшее время нельзя: время выбирают заново.
  useEffect(() => {
    const from = parseTime(getValues('start'));
    if (!lost || from === null || !isPastStart(date, from, new Date())) return;
    setValue('start', '');
    setValue('end', '');
  }, [lost, date, getValues, setValue]);

  const create = useCreateBooking();
  const update = useUpdateBooking();
  const sending = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const startRef = useRef<HTMLSelectElement | null>(null);
  const endRef = useRef<HTMLSelectElement | null>(null);
  const focusRescue = useFocusRescue(props.headingRef);

  const { focusOnOpen } = props;
  useEffect(() => {
    if (!focusOnOpen) return;
    const target = startRef.current?.disabled ? endRef.current : startRef.current;
    target?.focus();
  }, [focusOnOpen]);

  // После неудачной отправки: первое поле с ошибкой, иначе общее сообщение.
  useEffect(() => {
    if (submitCount === 0) return;
    const target =
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]:not(:disabled)') ??
      formRef.current?.querySelector<HTMLElement>('[data-form-error]');
    target?.focus();
  }, [submitCount]);

  if (status === 'finished') {
    return (
      <div className={styles.form} {...focusRescue}>
        <p>Бронь завершена: доступен только просмотр.</p>
        <button type="button" onClick={props.onCancel}>
          Закрыть
        </button>
      </div>
    );
  }

  const context = { date, bookings, now, editing };
  const start = ongoing ? editing!.start : startField.value;
  const startOptions = getStartOptions(context);
  const endOptions = getEndOptions(start, context);

  const changed = () => {
    clearErrors();
    setFailure(null);
    onValuesChange(getValues());
  };

  const changeStart = (value: string) => {
    startField.onChange(value);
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
        const changes = ongoing ? { end: draft.end } : draft;
        await update.mutateAsync({ id: editing.id, date, changes });
        props.onSaved(`Изменения сохранены: ${formatRange(draft)}`);
      } else {
        await create.mutateAsync(draft);
        props.onSaved(`Бронь создана: ${formatRange(draft)}`);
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
    lost && startField.value === '' && isPastStart(date, parseTime(savedStart) ?? 0, now);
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
        reverted={reverted}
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
          {...register('title', { onChange: changed })}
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
