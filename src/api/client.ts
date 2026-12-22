import type { z } from 'zod';
import type { Booking, BookingDraft } from '../domain/types';
import { ApiError } from './api-error';
import {
  bookingListSchema,
  bookingSchema,
  conflictBodySchema,
  notFoundBodySchema,
  validationBodySchema,
} from './schemas';

const BASE_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');

const NETWORK_MESSAGE = 'Нет связи с сервером. Проверьте подключение';
const UNKNOWN_MESSAGE = 'Сервер вернул неожиданный ответ. Попробуйте ещё раз';

interface RawResponse {
  status: number;
  ok: boolean;
  isHtml: boolean;
  text: string;
}

async function send(path: string, init: RequestInit): Promise<RawResponse> {
  const url = new URL(`${BASE_URL}${path}`, window.location.href);
  try {
    const response = await fetch(url, {
      ...init,
      headers: init.body ? { 'Content-Type': 'application/json' } : undefined,
    });
    return {
      status: response.status,
      ok: response.ok,
      isHtml: response.headers.get('Content-Type')?.includes('text/html') ?? false,
      text: await response.text(),
    };
  } catch (cause) {
    // Отмену пробрасываем как есть: это не проблема сети.
    if (init.signal?.aborted) throw cause;
    throw new ApiError({ kind: 'network' }, NETWORK_MESSAGE, { cause });
  }
}

function parseJson<T>(text: string, schema: z.ZodType<T>): T | undefined {
  try {
    return schema.safeParse(JSON.parse(text)).data;
  } catch {
    return undefined;
  }
}

function unknownError(status: number): ApiError {
  const message = status >= 500 ? 'Ошибка сервера. Попробуйте ещё раз' : UNKNOWN_MESSAGE;
  return new ApiError({ kind: 'unknown', status }, message);
}

function toApiError({ status, text }: RawResponse): ApiError {
  if (status === 409) {
    const body = parseJson(text, conflictBodySchema);
    if (body) return new ApiError({ kind: 'conflict', conflicts: body.conflicts }, body.message);
  }
  if (status === 422) {
    const body = parseJson(text, validationBodySchema);
    if (body) {
      const { fieldErrors = {}, formError, message } = body;
      return new ApiError({ kind: 'validation', fieldErrors, formError }, message);
    }
  }
  if (status === 404) {
    const body = parseJson(text, notFoundBodySchema);
    if (body) return new ApiError({ kind: 'notFound' }, body.message);
  }
  return unknownError(status);
}

async function requestJson<T>(path: string, schema: z.ZodType<T>, init: RequestInit): Promise<T> {
  const response = await send(path, init);
  if (!response.ok) throw toApiError(response);
  const body = parseJson(response.text, schema);
  if (body === undefined) throw unknownError(response.status);
  return body;
}

const bookingPath = (id: string) => `/api/bookings/${encodeURIComponent(id)}`;

export function getBookings(date: string, signal?: AbortSignal): Promise<Booking[]> {
  const query = new URLSearchParams({ date });
  return requestJson(`/api/bookings?${query}`, bookingListSchema, { signal });
}

export function createBooking(draft: BookingDraft): Promise<Booking> {
  return requestJson('/api/bookings', bookingSchema, {
    method: 'POST',
    body: JSON.stringify(draft),
  });
}

/** Частичное изменение. Чтобы убрать название, передайте title: ''. */
export function updateBooking(id: string, changes: Partial<BookingDraft>): Promise<Booking> {
  return requestJson(bookingPath(id), bookingSchema, {
    method: 'PATCH',
    body: JSON.stringify(changes),
  });
}

export async function deleteBooking(id: string): Promise<void> {
  const response = await send(bookingPath(id), { method: 'DELETE' });
  if (!response.ok) throw toApiError(response);
  // HTML с кодом 2xx — это не API (например, SPA-фолбэк хостинга).
  if (response.isHtml) throw unknownError(response.status);
}
