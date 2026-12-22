// @vitest-environment jsdom
import { http, HttpResponse } from 'msw/http';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, type ApiErrorInfo } from '../api/api-error';
import { createBooking, deleteBooking, getBookings, updateBooking } from '../api/client';
import type { Booking } from '../domain/types';
import { getDemoState, resetDemoState, setDemoState } from './demo-state';
import { createHandlers } from './handlers';
import { bookingStore, STORAGE_KEY } from './storage';

const TODAY = '2026-12-22';
const TOMORROW = '2026-12-23';
const first: Booking = { id: 'a', date: TOMORROW, start: '10:00', end: '11:00', title: 'Первая' };
const second: Booking = { id: 'b', date: TOMORROW, start: '12:00', end: '13:00' };
const past: Booking = { id: 'p', date: TODAY, start: '09:00', end: '10:00' };
const draft = { date: TOMORROW, start: '14:00', end: '15:00' };

const server = setupServer(...createHandlers());

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterAll(() => server.close());
beforeEach(() => {
  // Только Date: таймеры fetch и msw должны идти по-настоящему.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 22, 12, 10));
  bookingStore.write([first, second, past]);
});
afterEach(() => {
  server.resetHandlers();
  vi.restoreAllMocks();
  vi.useRealTimers();
  resetDemoState();
  localStorage.clear();
});

async function failure(promise: Promise<unknown>): Promise<ApiErrorInfo> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  if (!(error instanceof ApiError)) throw new Error('Ожидалась ApiError');
  return error.info;
}

const raw = (method: string, path: string, body: string) =>
  fetch(new URL(path, window.location.href), { method, body }).then(async (response) => ({
    status: response.status,
    body: (await response.json()) as unknown,
  }));

describe('успешные запросы', () => {
  it('GET возвращает брони даты по порядку', async () => {
    bookingStore.write([second, past, first]);
    await expect(getBookings(TOMORROW)).resolves.toEqual([first, second]);
  });

  it('POST создаёт бронь и обрезает название', async () => {
    const created = await createBooking({ ...draft, title: '  Встреча  ' });
    expect(created).toMatchObject({ ...draft, title: 'Встреча' });
    await expect(getBookings(TOMORROW)).resolves.toContainEqual(created);
  });

  it('пустое название не хранится', async () => {
    expect(await createBooking({ ...draft, title: '   ' })).not.toHaveProperty('title');
    expect(await updateBooking('a', { title: '' })).not.toHaveProperty('title');
  });

  it('PATCH частичный: остальные поля сохраняются', async () => {
    await expect(updateBooking('a', { end: '11:30' })).resolves.toEqual({
      ...first,
      end: '11:30',
    });
  });

  it('правка без изменения времени не конфликтует с собой', async () => {
    await expect(updateBooking('a', { start: '10:00', end: '11:00' })).resolves.toEqual(first);
  });

  it('DELETE удаляет бронь', async () => {
    await deleteBooking('a');
    await expect(getBookings(TOMORROW)).resolves.toEqual([second]);
  });
});

describe('ошибки', () => {
  it('409 содержит пересекающиеся брони', async () => {
    const info = await failure(createBooking({ ...draft, start: '10:30', end: '12:30' }));
    expect(info).toEqual({ kind: 'conflict', conflicts: [first, second] });
    await expect(failure(updateBooking('a', { start: '11:00', end: '12:15' }))).resolves.toEqual({
      kind: 'conflict',
      conflicts: [second],
    });
  });

  it('422 с ошибками по полям', async () => {
    const info = await failure(createBooking({ ...draft, start: '08:00', end: '08:10' }));
    expect(info).toMatchObject({
      kind: 'validation',
      fieldErrors: { start: expect.any(String) as string, end: expect.any(String) as string },
    });
  });

  it('422 с общей ошибкой: завершённую бронь нельзя изменить и удалить', async () => {
    const expected = { kind: 'validation', formError: expect.any(String) as string };
    await expect(failure(updateBooking('p', { end: '10:30' }))).resolves.toMatchObject(expected);
    await expect(failure(deleteBooking('p'))).resolves.toMatchObject(expected);
  });

  it('422 раньше 409', async () => {
    const info = await failure(createBooking({ ...draft, start: '10:00', end: '13:00' }));
    expect(info.kind).toBe('validation');
  });

  it('422 раньше 409 и при правке', async () => {
    const info = await failure(updateBooking('a', { start: '11:00', end: '13:30' }));
    expect(info.kind).toBe('validation');
  });

  it.each([
    ['битый JSON', '{'],
    ['неверные типы', JSON.stringify({ ...draft, start: 14 })],
    ['не объект', 'null'],
  ])('%s даёт 422 на POST и PATCH', async (_name, body) => {
    await expect(raw('POST', '/api/bookings', body)).resolves.toMatchObject({ status: 422 });
    await expect(raw('PATCH', '/api/bookings/a', body)).resolves.toMatchObject({ status: 422 });
  });

  it('404 раньше 422', async () => {
    await expect(raw('PATCH', '/api/bookings/none', '{')).resolves.toMatchObject({ status: 404 });
  });

  it('404 для правки и удаления несуществующей брони', async () => {
    await expect(failure(updateBooking('none', {}))).resolves.toEqual({ kind: 'notFound' });
    await expect(failure(deleteBooking('none'))).resolves.toEqual({ kind: 'notFound' });
  });

  it('GET с неверной датой даёт 422', async () => {
    await expect(failure(getBookings('2026-02-30'))).resolves.toMatchObject({
      kind: 'validation',
      fieldErrors: { date: expect.any(String) as string },
    });
  });

  it('переключатель даёт 500 на все методы раньше прочих проверок', async () => {
    setDemoState({ simulateServerError: true, simulateConflict: true });
    const expected = { kind: 'unknown', status: 500 };
    await expect(failure(getBookings(TOMORROW))).resolves.toEqual(expected);
    await expect(failure(createBooking(draft))).resolves.toEqual(expected);
    await expect(failure(updateBooking('none', {}))).resolves.toEqual(expected);
    await expect(failure(deleteBooking('p'))).resolves.toEqual(expected);
    expect(getDemoState().simulateConflict).toBe(true);
  });
});

describe('клиент и чужие ответы', () => {
  it('обрыв сети — network', async () => {
    server.use(http.all('*/api/*', () => HttpResponse.error()));
    await expect(failure(getBookings(TOMORROW))).resolves.toEqual({ kind: 'network' });
    await expect(failure(createBooking(draft))).resolves.toEqual({ kind: 'network' });
  });

  it.each([
    ['HTML со статусом 200', 200],
    ['404 без кода', 404],
    ['409 без тела по контракту', 409],
  ])('%s — unknown', async (_name, status) => {
    server.use(http.all('*/api/*', () => HttpResponse.html('<!doctype html>', { status })));
    const expected = { kind: 'unknown', status };
    await expect(failure(getBookings(TOMORROW))).resolves.toEqual(expected);
    await expect(failure(deleteBooking('a'))).resolves.toEqual(expected);
  });

  it('отмена запроса не превращается в network', async () => {
    const controller = new AbortController();
    const request = getBookings(TOMORROW, controller.signal);
    controller.abort();
    await expect(request).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('хранилище', () => {
  it.each([
    ['не JSON', '{'],
    ['не та форма', '[{"id":1}]'],
  ])('повреждённые данные (%s) заменяются начальными', async (_name, value) => {
    localStorage.setItem(STORAGE_KEY, value);
    const today = await getBookings(TODAY);
    expect(today.length).toBeGreaterThan(0);
    expect(localStorage.getItem(STORAGE_KEY)).toContain('seed-today-1');
  });

  it('при недоступном хранилище данные живут в памяти', async () => {
    const denied = () => {
      throw new DOMException('denied', 'SecurityError');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(denied);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(denied);
    bookingStore.reset();
    const created = await createBooking({ ...draft, start: '16:00', end: '17:00' });
    await expect(getBookings(TOMORROW)).resolves.toContainEqual(created);
  });
});

describe('имитация чужой брони', () => {
  it('срабатывает один раз и оставляет чужую бронь в списке', async () => {
    setDemoState({ simulateConflict: true });
    const info = await failure(createBooking(draft));
    expect(info.kind).toBe('conflict');
    expect(getDemoState().simulateConflict).toBe(false);
    const list = await getBookings(TOMORROW);
    expect(list).toHaveLength(3);
    if (info.kind === 'conflict') expect(list).toContainEqual(info.conflicts[0]);
  });

  it('настоящий конфликт не расходует переключатель', async () => {
    setDemoState({ simulateConflict: true });
    await failure(createBooking({ ...draft, start: '10:00', end: '11:00' }));
    expect(getDemoState().simulateConflict).toBe(true);
    await expect(getBookings(TOMORROW)).resolves.toHaveLength(2);
  });

  it('нет места: запрос проходит, переключатель включён, причина записана', async () => {
    setDemoState({ simulateConflict: true });
    await expect(updateBooking('a', { end: '10:45' })).resolves.toMatchObject({ end: '10:45' });
    expect(getDemoState()).toMatchObject({
      simulateConflict: true,
      noRoomReason: expect.any(String) as string,
    });
  });
});
