import { useState } from 'react';
import { isPastStart, MIN_DURATION, WORKDAY_END } from '../domain/booking-rules';
import { toLocalDate } from '../domain/time';
import { BookingForm, type BookingFormProps } from './booking-form';
import styles from './booking-form.module.css';

/** Монтируется заново на каждый сеанс формы (key в App). */
export function FormPanel(props: BookingFormProps) {
  const { date, now, editing } = props;
  const isPastDate = date < toLocalDate(now);
  const noTimeLeft = isPastStart(date, WORKDAY_END - MIN_DURATION, now);
  // Решение принимается при открытии: форма, открытая вовремя, не исчезает вместе с вводом.
  const [closed] = useState(() => !editing && noTimeLeft);

  return (
    <section className={styles.panel} aria-labelledby="form-title">
      <h2 id="form-title">{editing ? 'Изменение брони' : 'Новая бронь'}</h2>
      {closed ? (
        <p>
          {isPastDate
            ? 'Дата уже прошла: брони доступны только для просмотра.'
            : 'На сегодня свободного времени для новой брони не осталось. Выберите другой день.'}
        </p>
      ) : (
        <BookingForm {...props} />
      )}
    </section>
  );
}
