// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, configure, renderHook, waitFor } from '@testing-library/react';
import { onlineManager } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw/http';
import { setupServer } from 'msw/node';
import type { ReactNode } from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { useBookings, useCreateBooking, useDeleteBooking, useUpdateBooking } from './hooks';
import { createQueryClient } from './query-client';

// Под нагрузкой стандартной секунды не хватает.
configure({ asyncUtilTimeout: 5000 });

const date = '2026-12-23';
const draft = { date, start: '10:00', end: '11:00' };
const server = setupServer();
let requests: string[] = [];

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  server.events.on('request:start', ({ request }) => requests.push(request.method));
});
afterAll(() => server.close());
afterEach(() => {
  cleanup();
  server.resetHandlers();
  onlineManager.setOnline(true);
  requests = [];
});

const error = (status: number) =>
  HttpResponse.json({ code: 'X', message: 'x', conflicts: [] }, { status });

function setup<T>(useHook: () => T) {
  const client = createQueryClient();
  return renderHook(() => ({ list: useBookings(date), action: useHook() }), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

describe('хуки', () => {
  it('ошибка списка — один запрос без повторов', async () => {
    server.use(http.get('*/api/bookings', () => HttpResponse.error()));
    const { result } = setup(useCreateBooking);
    await waitFor(() => expect(result.current.list.isError).toBe(true));
    expect(requests).toEqual(['GET']);
  });

  it.each([
    ['409', () => error(409), ['GET', 'POST', 'GET']],
    ['сетевой ошибки', () => HttpResponse.error(), ['GET', 'POST', 'GET']],
    ['500', () => error(500), ['GET', 'POST', 'GET']],
    ['422', () => error(422), ['GET', 'POST', 'GET']],
  ])('запросы после %s', async (_name, respond, expected) => {
    server.use(
      http.get('*/api/bookings', () => HttpResponse.json([])),
      http.post('*/api/bookings', respond),
    );
    const { result } = setup(useCreateBooking);
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));
    result.current.action.mutate(draft);
    await waitFor(() => expect(result.current.action.isError).toBe(true));
    expect(requests).toEqual(expected);
  });

  it('без сети по мнению браузера запросы всё равно уходят, а не встают на паузу', async () => {
    server.use(
      http.get('*/api/bookings', () => HttpResponse.error()),
      http.post('*/api/bookings', () => HttpResponse.error()),
    );
    onlineManager.setOnline(false);
    const { result } = setup(useCreateBooking);
    await waitFor(() => expect(result.current.list.isError).toBe(true));
    result.current.action.mutate(draft);
    await waitFor(() => expect(result.current.action.isError).toBe(true));
    expect(requests).toContain('POST');
  });

  it('после 404 при правке список перезапрашивается', async () => {
    server.use(
      http.get('*/api/bookings', () => HttpResponse.json([])),
      http.patch('*/api/bookings/:id', () =>
        HttpResponse.json({ code: 'BOOKING_NOT_FOUND', message: 'x' }, { status: 404 }),
      ),
    );
    const { result } = setup(useUpdateBooking);
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));
    result.current.action.mutate({ id: 'a', date, changes: {} });
    await waitFor(() => expect(result.current.action.isError).toBe(true));
    expect(requests).toEqual(['GET', 'PATCH', 'GET']);
  });

  it('после успешного удаления список перезапрашивается', async () => {
    server.use(
      http.get('*/api/bookings', () => HttpResponse.json([])),
      http.delete('*/api/bookings/:id', () => new HttpResponse(null, { status: 204 })),
    );
    const { result } = setup(useDeleteBooking);
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));
    result.current.action.mutate({ id: 'a', date });
    await waitFor(() => expect(result.current.action.isSuccess).toBe(true));
    expect(requests).toEqual(['GET', 'DELETE', 'GET']);
  });
});
