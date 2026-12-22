import { useState, type RefObject } from 'react';
import { isPastStart, MIN_DURATION, WORKDAY_END } from '../domain/booking-rules';
import { toLocalDate } from '../domain/time';
import { BookingForm, type BookingFormProps } from './booking-form';
import styles from './booking-form.module.css';
import { useFocusRescue } from './use-focus-rescue';

type Props = Omit<BookingFormProps, 'headingRef'> & {
  sessionKey: number;
  headingRef: RefObject<HTMLHeadingElement | null>;
  notice: string;
};

export function FormPanel({ sessionKey, notice, headingRef, ...props }: Props) {
  // Здесь, а не в форме: сама форма при смене сеанса размонтируется.
  const focusRescue = useFocusRescue(headingRef);

  return (
    <section className={styles.panel} aria-labelledby="form-title" {...focusRescue}>
      <h2 id="form-title" ref={headingRef} tabIndex={-1}>
        {props.editing ? 'Изменение брони' : 'Новая бронь'}
      </h2>
      {/* Область живёт дольше сеанса формы: иначе скринридер не озвучит появившийся текст. */}
      <p role="status" className={styles.notice}>
        {notice}
      </p>
      <FormSession key={sessionKey} {...props} headingRef={headingRef} />
    </section>
  );
}

function FormSession(props: BookingFormProps) {
  const { date, now, editing } = props;
  const isPastDate = date < toLocalDate(now);
  const noTimeLeft = isPastStart(date, WORKDAY_END - MIN_DURATION, now);
  // Решение принимается при открытии: форма, открытая вовремя, не исчезает вместе с вводом.
  const [closed] = useState(() => !editing && noTimeLeft);

  if (!closed) return <BookingForm {...props} />;
  return (
    <p>
      {isPastDate
        ? 'Дата уже прошла: брони доступны только для просмотра.'
        : 'На сегодня свободного времени для новой брони не осталось. Выберите другой день.'}
    </p>
  );
}
