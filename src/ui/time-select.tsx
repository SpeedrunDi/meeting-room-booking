import { useId, type Ref } from 'react';
import type { TimeOption } from '../domain/slots';
import styles from './booking-form.module.css';

const REASONS = { past: 'прошло', busy: 'занято' } as const;

interface Props {
  label: string;
  value: string;
  options: TimeOption[];
  error?: string;
  disabled?: boolean;
  ref?: Ref<HTMLSelectElement>;
  onChange?: (value: string) => void;
}

export function TimeSelect({ label, value, options, error, disabled, ref, onChange }: Props) {
  const id = useId();
  // Выбранное значение не должно пропадать, даже если его больше нет среди вариантов.
  const missing = value !== '' && !options.some((option) => option.value === value);
  const shown: TimeOption[] = missing ? [...options, { value, disabledReason: null }] : options;

  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        ref={ref}
        value={value}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => onChange?.(event.target.value)}
      >
        <option value="" disabled>
          Выберите
        </option>
        {shown.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabledReason !== null}>
            {option.disabledReason
              ? `${option.value} — ${REASONS[option.disabledReason]}`
              : option.value}
          </option>
        ))}
      </select>
      {error && (
        <p id={`${id}-error`} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
