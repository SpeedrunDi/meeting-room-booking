import { useRef, useState, type ReactNode } from 'react';
import { useBookings } from '../api/hooks';
import { toLocalDate } from '../domain/time';
import type { Booking, TimeRange } from '../domain/types';
import styles from './app.module.css';
import { ConfirmDialog, type Confirmation } from './confirm-dialog';
import { DatePicker } from './date-picker';
import { Footer } from './footer';
import { FormPanel } from './form-panel';
import { EMPTY_VALUES, toFormValues } from './form-values';
import { formatRange } from './format';
import { Timeline } from './timeline';
import { useDeletion } from './use-deletion';
import { useFocusRescue } from './use-focus-rescue';
import { useFormSession } from './use-form-session';
import { useNow } from './use-now';

export function App({ demoPanel }: { demoPanel?: ReactNode }) {
  const now = useNow();
  const today = toLocalDate(now);
  // Смена суток не меняет выбранную дату: она задаётся только пользователем.
  const [date, setDate] = useState(() => toLocalDate(new Date()));
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [notice, setNotice] = useState('');
  // Пока идёт сохранение, уйти из сеанса формы нельзя: иначе результат потеряется.
  const [saving, setSaving] = useState(false);
  const form = useFormSession();
  const { session } = form;
  const dayHeading = useRef<HTMLHeadingElement>(null);
  const formHeading = useRef<HTMLHeadingElement>(null);
  const dayFocus = useFocusRescue(dayHeading);

  const list = useBookings(date);
  const bookings = list.data ?? [];
  // Фокус после удаления не трогаем: если он был на исчезнувшем, его подхватит useFocusRescue.
  const deletion = useDeletion(list.isError, date, (booking) => form.closeEditing(booking.id));

  // Свежая версия из списка; если брони там уже нет, остаётся снимок на момент открытия.
  const found = bookings.find((booking) => booking.id === session.editing?.id);
  const editing = found ?? session.editing;
  const missing =
    editing !== undefined &&
    list.data !== undefined &&
    !found &&
    deletion.pendingId !== editing.id;

  const openSession = (next: Parameters<typeof form.open>[0]) => {
    form.open(next);
    setNotice('');
  };

  const openEmpty = () =>
    openSession(() => ({ defaults: EMPTY_VALUES, focusOnOpen: false }));

  /** Уход из правки с несохранёнными изменениями требует подтверждения. */
  const leaveForm = (action: () => void) => {
    if (saving) return;
    if (!form.isDirtyEdit()) return action();
    setConfirmation({
      title: 'Отменить изменения?',
      text: 'Изменения брони не сохранены и будут потеряны.',
      confirmLabel: 'Отменить изменения',
      cancelLabel: 'Продолжить правку',
      onConfirm: action,
    });
  };

  const changeDate = (next: string) => {
    if (next === date) return;
    // Запоминаем до диалога: то, что завершится при открытом диалоге, пользователь ещё не видел.
    const seen = deletion.result;
    leaveForm(() => {
      setDate(next);
      deletion.dismiss(seen);
      openSession((title) => ({ defaults: { ...EMPTY_VALUES, title }, focusOnOpen: false }));
    });
  };

  const pickRange = (range: TimeRange) =>
    leaveForm(() =>
      openSession((title) => ({ defaults: { ...range, title }, focusOnOpen: true })),
    );

  const edit = (booking: Booking) =>
    leaveForm(() =>
      openSession(() => ({
        editing: booking,
        defaults: toFormValues(booking),
        focusOnOpen: true,
      })),
    );

  const askDelete = (booking: Booking) => {
    if (saving || deletion.pendingId) return;
    setConfirmation({
      title: 'Удалить бронь?',
      text: `${formatRange(booking)}, ${booking.title ?? 'без названия'}`,
      confirmLabel: 'Удалить',
      cancelLabel: 'Оставить',
      onConfirm: () => void deletion.run(booking),
    });
  };

  const orphanError =
    deletion.error && !bookings.some((booking) => booking.id === deletion.error?.id)
      ? deletion.error.message
      : undefined;

  return (
    <div className={styles.page}>
      <header>
        <h1>Бронирование переговорной</h1>
      </header>
      <main className={styles.main}>
        {demoPanel}
        <DatePicker date={date} today={today} busy={saving} onChange={changeDate} />
        <div className={styles.columns}>
          <section className={styles.column} aria-labelledby="day-title" {...dayFocus}>
            <h2 id="day-title" ref={dayHeading} tabIndex={-1}>
              Расписание на день
            </h2>
            <p role="status" className={styles.notice}>
              {deletion.notice}
            </p>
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
            {orphanError && <p role="alert">{orphanError}</p>}
            {list.data && (
              <>
                {list.data.length === 0 && <p>На этот день броней нет.</p>}
                <Timeline
                  date={date}
                  now={now}
                  bookings={list.data}
                  busy={saving}
                  deletingId={deletion.pendingId}
                  deleteError={deletion.error}
                  onPick={pickRange}
                  onEdit={edit}
                  onDelete={askDelete}
                />
              </>
            )}
          </section>
          <FormPanel
            sessionKey={session.key}
            headingRef={formHeading}
            notice={notice}
            date={date}
            now={now}
            bookings={bookings}
            loading={list.isPending}
            listFailed={list.isError}
            editing={editing}
            missing={missing}
            defaultValues={session.defaults}
            focusOnOpen={session.focusOnOpen}
            onValuesChange={form.rememberValues}
            onSavingChange={setSaving}
            onSubmitAttempt={() => setNotice('')}
            onSaved={(message) => {
              openEmpty();
              setNotice(message);
              formHeading.current?.focus();
            }}
            onCancel={() => {
              openEmpty();
              formHeading.current?.focus();
            }}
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
