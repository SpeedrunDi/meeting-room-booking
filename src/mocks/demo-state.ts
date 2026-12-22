/** Переключатели демо-режима. В контракт API не входят. */
export interface DemoState {
  /** Одноразовый: следующая подходящая отправка получит 409. */
  simulateConflict: boolean;
  /** Пока включён, все запросы получают 500. */
  simulateServerError: boolean;
  /** Почему «чужую бронь» не удалось добавить. */
  noRoomReason: string | null;
}

const initial: DemoState = {
  simulateConflict: false,
  simulateServerError: false,
  noRoomReason: null,
};

let state = initial;
const listeners = new Set<() => void>();

// Функции рассчитаны на useSyncExternalStore: объект меняется только вместе с данными.
export const getDemoState = (): DemoState => state;

export function subscribeDemoState(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setDemoState(patch: Partial<DemoState>): void {
  const resetReason = patch.simulateConflict !== undefined && { noRoomReason: null };
  state = { ...state, ...resetReason, ...patch };
  listeners.forEach((listener) => listener());
}

export const resetDemoState = (): void => setDemoState(initial);
