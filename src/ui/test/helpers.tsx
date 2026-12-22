import '@testing-library/jest-dom/vitest';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, configure, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw/http';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest';
import { createQueryClient } from '../../api/query-client';
import type { Booking } from '../../domain/types';
import { DemoPanel } from '../../mocks/demo-panel';
import { resetDemoState } from '../../mocks/demo-state';
import { createHandlers } from '../../mocks/handlers';
import { bookingStore } from '../../mocks/storage';
import { App } from '../app';

// Стандартной секунды под нагрузкой не хватает; на успешный прогон запас не влияет.
configure({ asyncUtilTimeout: 5000 });

export const TODAY = '2026-12-22';
export const ongoing: Booking = {
  id: 'o',
  date: TODAY,
  start: '12:00',
  end: '13:00',
  title: 'Созвон',
};
export const upcoming: Booking = {
  id: 'u',
  date: TODAY,
  start: '15:00',
  end: '16:00',
  title: 'Демо',
};
export const finished: Booking = { id: 'f', date: TODAY, start: '09:00', end: '10:00' };

/**
 * jsdom не реализует модальный dialog. Замена повторяет важное в браузере: фокус уходит внутрь
 * и возвращается только при close() элемента, который ещё в документе; событие close асинхронно.
 */
export function mockDialog() {
  const returnTo = new WeakMap<HTMLDialogElement, Element | null>();
  HTMLDialogElement.prototype.showModal = function () {
    returnTo.set(this, document.activeElement);
    this.open = true;
    this.querySelector('button')?.focus();
  };
  HTMLDialogElement.prototype.close = function () {
    if (!this.open) return;
    this.open = false;
    const previous = returnTo.get(this);
    if (this.isConnected && previous instanceof HTMLElement) previous.focus();
    queueMicrotask(() => this.dispatchEvent(new Event('close')));
  };
}

export const server = setupServer(...createHandlers());
export const requests: string[] = [];

/** Общая подготовка: вызывается один раз в начале каждого файла тестов. */
export function setupAppEnvironment() {
  beforeAll(() => {
    mockDialog();
    server.listen({ onUnhandledFrame: 'error' });
    server.events.on('request:start', ({ request }) => requests.push(request.method));
  });
  afterAll(() => server.close());
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    setTime(12, 10);
    bookingStore.write([finished, ongoing, upcoming]);
    requests.length = 0;
  });
  afterEach(() => {
    cleanup();
    server.resetHandlers();
    vi.useRealTimers();
    resetDemoState();
    localStorage.clear();
  });
}

export const setTime = (hours: number, minutes: number) =>
  vi.setSystemTime(new Date(2026, 11, 22, hours, minutes));

/** Переводит часы и даёт приложению это заметить, как при возврате на вкладку. */
export function passTime(hours: number, minutes: number) {
  setTime(hours, minutes);
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
}

export function removeFromStore(id: string) {
  bookingStore.write(bookingStore.read().filter((booking) => booking.id !== id));
}

export function setup() {
  const client = createQueryClient();
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={client}>
      <App demoPanel={<DemoPanel />} />
    </QueryClientProvider>,
  );
  return { user, client };
}

export async function open() {
  const context = setup();
  await screen.findByRole('list');
  return context;
}

/** Придерживает ответы на запросы метода, пока тест их не отпустит. */
export function holdResponses(method: 'post' | 'patch' | 'delete') {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  // Без возвращаемого ответа запрос уходит дальше, в обычный обработчик.
  const wait = async () => {
    await gate;
  };
  server.use(http[method]('*/api/bookings', wait), http[method]('*/api/bookings/:id', wait));
  return release;
}

export const startSelect = () => screen.getByRole('combobox', { name: 'Начало' });
export const endSelect = () => screen.getByRole('combobox', { name: 'Конец' });
export const titleInput = () => screen.getByRole('textbox', { name: /Название/ });
export const button = (name: string | RegExp) => screen.getByRole('button', { name });
export const dialog = () => screen.getByRole('dialog');
export const heading = (name: string) => screen.getByRole('heading', { name });
export const sent = (method: string) => requests.filter((item) => item === method);
