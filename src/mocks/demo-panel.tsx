import { useQueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { getDemoState, resetDemoState, setDemoState, subscribeDemoState } from './demo-state';
import styles from './demo-panel.module.css';
import { bookingStore } from './storage';

export function DemoPanel() {
  const state = useSyncExternalStore(subscribeDemoState, getDemoState);
  const queryClient = useQueryClient();

  const reset = () => {
    bookingStore.reset();
    resetDemoState();
    void queryClient.invalidateQueries();
  };

  return (
    <details className={styles.panel}>
      <summary>Демо-режим: проверка ошибок сервера</summary>
      <label>
        <input
          type="checkbox"
          checked={state.simulateConflict}
          onChange={(event) => setDemoState({ simulateConflict: event.target.checked })}
        />
        Имитировать чужую бронь
      </label>
      <p>Перед следующим сохранением это время займут: придёт ответ 409. Срабатывает один раз.</p>
      <p role="status">{state.noRoomReason}</p>
      <label>
        <input
          type="checkbox"
          checked={state.simulateServerError}
          onChange={(event) => setDemoState({ simulateServerError: event.target.checked })}
        />
        Имитировать ошибку сервера
      </label>
      <p>Пока включено, все запросы получают ответ 500.</p>
      <button type="button" onClick={reset}>
        Сбросить демо-данные
      </button>
    </details>
  );
}
