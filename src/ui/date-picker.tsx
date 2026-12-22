import { useState } from 'react';
import { isValidDate } from '../domain/time';
import styles from './date-picker.module.css';
import { addDays, formatLongDate } from './format';

interface Props {
  date: string;
  today: string;
  /** Идёт сохранение: дату не сменить, но фокус на кнопках остаётся. */
  busy: boolean;
  onChange: (date: string) => void;
}

// Пока год набирают с клавиатуры, input отдаёт «0002-…»: такие значения не применяем.
const EARLIEST = '2000-01-01';

export function DatePicker({ date, today, busy, onChange }: Props) {
  const [text, setText] = useState(date);
  const [shownDate, setShownDate] = useState(date);
  if (date !== shownDate) {
    setShownDate(date);
    setText(date);
  }

  const handleInput = (value: string) => {
    if (isValidDate(value) && value >= EARLIEST) {
      // Показываем прежнюю дату, пока родитель не примет новую (может спросить подтверждение).
      setText(date);
      onChange(value);
    } else {
      setText(value);
    }
  };

  return (
    <div className={styles.picker}>
      <label className={styles.field}>
        Дата
        <input
          type="date"
          readOnly={busy}
          value={text}
          onChange={(event) => handleInput(event.target.value)}
          onBlur={() => setText(date)}
        />
      </label>
      <div className={styles.buttons}>
        <button type="button" aria-disabled={busy} onClick={() => onChange(addDays(date, -1))}>
          Предыдущий день
        </button>
        <button type="button" aria-disabled={busy} onClick={() => onChange(today)}>
          Сегодня
        </button>
        <button type="button" aria-disabled={busy} onClick={() => onChange(addDays(date, 1))}>
          Следующий день
        </button>
      </div>
      <p className={styles.long} aria-live="polite">
        {formatLongDate(date)}
      </p>
    </div>
  );
}
