import { useRef, useState, type ReactNode } from 'react';
import { useBookings, useDeleteBooking } from '../api/hooks';
import { toLocalDate } from '../domain/time';
import type { Booking, TimeRange } from '../domain/types';
import styles from './app.module.css';
import { ConfirmDialog, type Confirmation } from './confirm-dialog';
import { DatePicker } from './date-picker';
import { Footer } from './footer';
import { FormPanel } from './form-panel';
import { EMPTY_VALUES, toFormValues, type FormValues } from './form-values';
import { formatRange } from './format';
import { Timeline } from './timeline';
import { useNow } from './use-now';

/** Сеанс формы: смена key — единственный способ сбросить введённые значения. */
interface Session {
  key: number;
  editing?: Booking;
  defaults: FormValues;
  focusOnOpen: boolean;
}

const emptySession = (key: number): Session => ({ key, defaults: EMPTY_VALUES, focusOnOpen: false });

export function App({ demoPanel }: { demoPanel?: ReactNode }) {
  const now = useNow();
  const today = toLocalDate(now);
  // Смена суток не меняет выбранную дату: она задаётся только пользователем.
  const [date, setDate] = useState(() => toLocalDate(new Date()));
  const [session, setSession] = useState<Session>(() => emptySession(0));
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [notice, setNotice] = useState('');
  const [deleteError, setDeleteError] = useState<{ id: string; message: string }>();
  const typed = useRef<{ key: number; values: FormValues }>(null);

  const list = useBookings(date);
  const bookings = list.data ?? [];
  const remove = useDeleteBooking();

  // Свежая версия из списка; если брони там уже нет, остаётся снимок на момент открытия.
  const editing =
    session.editing &&
    (bookings.find((booking) => booking.id === session.editing?.id) ?? session.editing);

  const typedValues = () =>
    typed.current?.key === session.key ? typed.current.values : session.defaults;

  const openSession = (next: Omit<Session, 'key'>) => {
    setSession({ ...next, key: session.key + 1 });
    setNotice('');
  };

  /** Уход из правки с несохранёнными изменениями требует подтверждения. */
  const leaveForm = (action: () => void) => {
    const values = typedValues();
    const dirty =
      session.editing &&
      (values.start !== session.defaults.start ||
        values.end !== session.defaults.end ||
        values.title !== session.defaults.title);
    if (!dirty) return action();
    setConfirmation({
      title: 'Отменить изменения?',
      text: 'Изменения брони не сохранены и будут потеряны.',
      confirmLabel: 'Отменить изменения',
      cancelLabel: 'Продолжить правку',
      onConfirm: action,
    });
  };

  // Название новой брони переживает выбор другого времени и даты.
  const keptTitle = () => (session.editing ? '' : typedValues().title);

  const changeDate = (next: string) => {
    if (next === date) return;
    leaveForm(() => {
      setDate(next);
      setDeleteError(undefined);
      openSession({ defaults: { ...EMPTY_VALUES, title: keptTitle() }, focusOnOpen: false });
    });
  };

  const pickRange = (range: TimeRange) =>
    leaveForm(() => openSession({ defaults: { ...range, title: keptTitle() }, focusOnOpen: true }));

  const edit = (booking: Booking) =>
    leaveForm(() =>
      openSession({ editing: booking, defaults: toFormValues(booking), focusOnOpen: true }),
    );

  const deleteBooking = async (booking: Booking) => {
    setDeleteError(undefined);
    setNotice('');
    try {
      await remove.mutateAsync({ id: booking.id, date: booking.date });
      setSession((current) =>
        current.editing?.id === booking.id ? emptySession(current.key + 1) : current,
      );
      setNotice(`Бронь удалена: ${formatRange(booking)}`);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'попробуйте ещё раз';
      setDeleteError({
        id: booking.id,
        message: `Не удалось удалить бронь ${formatRange(booking)}. ${reason}`,
      });
    }
  };

  const askDelete = (booking: Booking) =>
    setConfirmation({
      title: 'Удалить бронь?',
      text: `${formatRange(booking)}, ${booking.title ?? 'без названия'}`,
      confirmLabel: 'Удалить',
      cancelLabel: 'Оставить',
      onConfirm: () => void deleteBooking(booking),
    });

  const orphanError = deleteError && !bookings.some((booking) => booking.id === deleteError.id);

  return (
    <div className={styles.page}>
      <header>
        <h1>Бронирование переговорной</h1>
      </header>
      {demoPanel}
      <DatePicker date={date} today={today} onChange={changeDate} />
      <p role="status" className={styles.notice}>
        {notice}
      </p>
      <main className={styles.main}>
        <section className={styles.column} aria-labelledby="day-title">
          <h2 id="day-title">Расписание на день</h2>
          {list.isPending && <p role="status">Загружаем брони…</p>}
          {list.isError && (
            <>
              <p role="alert">
                {list.data ? 'Не удалось обновить список, показаны прежние данные. ' : ''}
                {list.error.message}
              </p>
              <button type="button" onClick={() => void list.refetch()}>
                Повторить
              </button>
            </>
          )}
          {orphanError && <p role="alert">{deleteError.message}</p>}
          {list.data && (
            <>
              {list.data.length === 0 && <p>На этот день броней нет.</p>}
              <Timeline
                date={date}
                now={now}
                bookings={list.data}
                deletingId={remove.isPending ? remove.variables.id : undefined}
                deleteError={deleteError}
                onPick={pickRange}
                onEdit={edit}
                onDelete={askDelete}
              />
            </>
          )}
        </section>
        <div className={styles.column}>
          <FormPanel
            key={session.key}
            date={date}
            now={now}
            bookings={bookings}
            loading={list.isPending}
            editing={editing}
            defaultValues={session.defaults}
            focusOnOpen={session.focusOnOpen}
            onValuesChange={(values) => {
              typed.current = { key: session.key, values: { ...values } };
            }}
            onSaved={(message) => {
              // Пока шёл запрос, пользователь мог открыть другой сеанс: его не трогаем.
              setSession((current) =>
                current.key === session.key ? emptySession(current.key + 1) : current,
              );
              setNotice(message);
            }}
            onCancel={() => openSession({ defaults: EMPTY_VALUES, focusOnOpen: false })}
          />
        </div>
      </main>
      <Footer />
      {confirmation && (
        <ConfirmDialog {...confirmation} onClose={() => setConfirmation(null)} />
      )}
    </div>
  );
}
