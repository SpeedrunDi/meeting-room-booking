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
  const answered = useRef(false);

  // Сначала close(), пока dialog в документе: иначе браузер не вернёт фокус.
  const answer = (action?: () => void) => {
    answered.current = true;
    ref.current?.close();
    props.onClose();
    action?.();
  };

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
      // Закрытие по Esc. Событие close асинхронно: от кнопок оно уже обработано, а после
      // повторного запуска эффекта в StrictMode диалог снова открыт.
      onClose={() => {
        if (!answered.current && !ref.current?.open) props.onClose();
      }}
    >
      <h2 id={titleId}>{props.title}</h2>
      <p>{props.text}</p>
      <div className={styles.actions}>
        <button type="button" onClick={() => answer()}>
          {props.cancelLabel}
        </button>
        <button
          type="button"
          data-variant="primary"
          onClick={() => answer(props.onConfirm)}
        >
          {props.confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
