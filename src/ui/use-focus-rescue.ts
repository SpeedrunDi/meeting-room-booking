import { useLayoutEffect, useRef, type FocusEvent, type RefObject } from 'react';

/**
 * Если элемент с фокусом внутри контейнера исчез или стал disabled,
 * переносит фокус на запасной элемент, чтобы он не уходил в body.
 * Обработчики вешаются на контейнер; проверка идёт после каждой перерисовки вызывающего.
 */
export function useFocusRescue(fallback: RefObject<HTMLElement | null>) {
  const last = useRef<Element | null>(null);

  useLayoutEffect(() => {
    const element = last.current;
    if (!element) return;
    const lost = !element.isConnected || element.matches(':disabled');
    const adrift = document.activeElement === document.body || document.activeElement === element;
    if (lost && adrift) {
      last.current = null;
      fallback.current?.focus();
    }
  });

  return {
    onFocus: (event: FocusEvent) => {
      last.current = event.target;
    },
    onBlur: (event: FocusEvent) => {
      // Без relatedTarget фокус мог пропасть вместе с элементом: запоминаем до проверки.
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
        last.current = null;
      }
    },
  };
}
