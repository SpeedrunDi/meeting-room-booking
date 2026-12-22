import { useEffect, useRef } from 'react';

/** Перенос фокуса в форму: при открытии и после неудачной отправки. */
export function useFormFocus(focusOnOpen: boolean, submitCount: number) {
  const formRef = useRef<HTMLFormElement>(null);
  const startRef = useRef<HTMLSelectElement | null>(null);
  const endRef = useRef<HTMLSelectElement | null>(null);

  useEffect(() => {
    if (!focusOnOpen) return;
    const target = startRef.current?.disabled ? endRef.current : startRef.current;
    target?.focus();
  }, [focusOnOpen]);

  // Первое поле с ошибкой, иначе общее сообщение.
  useEffect(() => {
    if (submitCount === 0) return;
    const target =
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]:not(:disabled)') ??
      formRef.current?.querySelector<HTMLElement>('[data-form-error]');
    target?.focus();
  }, [submitCount]);

  return { formRef, startRef, endRef };
}
