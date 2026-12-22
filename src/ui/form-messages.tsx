import styles from './booking-form.module.css';

interface Props {
  lost: boolean;
  /** Пропажу обнаружила своя отправка, а не фоновое обновление списка. */
  lostOnSubmit: boolean;
  timeCleared: boolean;
  ongoing: boolean;
  reverted: boolean;
  formError?: string;
  hasFieldErrors: boolean;
}

/*
 * Сообщения с data-form-error получают фокус после неудачной отправки, поэтому
 * role="alert" ставится только там, где фокус не придёт: иначе текст озвучат дважды.
 */
export function FormMessages(props: Props) {
  return (
    <>
      {props.lost && (
        <div
          className={styles.formError}
          role={props.lostOnSubmit ? undefined : 'alert'}
          data-form-error
          tabIndex={-1}
        >
          <p>Этой брони уже нет: её удалили. Введённое можно сохранить как новую бронь.</p>
          {props.timeCleared && <p>Прежнее время уже прошло, выберите новое.</p>}
        </div>
      )}
      {props.ongoing && (
        <p role="status">
          {props.reverted
            ? 'Бронь уже началась: начало и название возвращены к сохранённым, изменить можно только окончание.'
            : 'Бронь уже идёт: можно изменить только время окончания.'}
        </p>
      )}
      {props.formError && (
        <div
          className={styles.formError}
          role={props.hasFieldErrors ? 'alert' : undefined}
          data-form-error
          tabIndex={-1}
        >
          {props.formError}
        </div>
      )}
    </>
  );
}
