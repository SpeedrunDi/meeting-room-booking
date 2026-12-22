import { useEffect, useId, useRef } from 'react';
import styles from './confirm-dialog.module.css';

export interface Confirmation {
  title: string;
  text: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
}

export function ConfirmDialog(props: Confirmation & { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // close() возвращает фокус туда, где он был до открытия.
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      // Закрытие по Esc. Проверка open отсекает событие от повторного запуска эффекта в StrictMode.
      onClose={() => {
        if (!ref.current?.open) props.onClose();
      }}
    >
      <h2 id={titleId}>{props.title}</h2>
      <p>{props.text}</p>
      <div className={styles.actions}>
        <button type="button" onClick={props.onClose}>
          {props.cancelLabel}
        </button>
        <button
          type="button"
          data-variant="primary"
          onClick={() => {
            props.onClose();
            props.onConfirm();
          }}
        >
          {props.confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
