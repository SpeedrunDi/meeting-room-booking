import { http, HttpResponse, type HttpResponseResolver } from 'msw/http';
import { delay } from 'msw/utils/delay';
import { z } from 'zod';
import { findConflicts, validateCreate, validateDelete, validateUpdate } from '../domain/booking-rules';
import { isValidDate } from '../domain/time';
import type { Booking, BookingDraft, ValidationError } from '../domain/types';
import { getDemoState, setDemoState } from './demo-state';
import { pickForeignSlot } from './foreign-booking';
import { bookingStore } from './storage';

const draftSchema = z.object({
  date: z.string(),
  start: z.string(),
  end: z.string(),
  title: z.string().optional(),
});
const changesSchema = draftSchema.partial();

const NO_ROOM_REASON =
  'Нет свободного времени для чужой брони рядом с выбранным. Переключатель остаётся включённым';

function validationFailed(fieldErrors?: Record<string, string>, formError?: string) {
  return HttpResponse.json(
    { code: 'VALIDATION_FAILED', message: 'Проверьте введённые данные', fieldErrors, formError },
    { status: 422 },
  );
}

function rulesFailed(errors: ValidationError[]) {
  const fieldErrors: Record<string, string> = {};
  let formError: string | undefined;
  for (const { field, message } of errors) {
    if (field === 'form') formError ??= message;
    else fieldErrors[field] ??= message;
  }
  return validationFailed(fieldErrors, formError);
}

const malformed = () => validationFailed(undefined, 'Некорректное тело запроса');

const notFound = () =>
  HttpResponse.json(
    { code: 'BOOKING_NOT_FOUND', message: 'Бронь не найдена: возможно, её уже удалили' },
    { status: 404 },
  );

// undefined не пройдёт схему, поэтому битый JSON даёт тот же 422, что и неверные типы.
const readBody = (request: Request): Promise<unknown> => request.json().catch(() => undefined);

function toBooking(id: string, { date, start, end, title }: BookingDraft): Booking {
  const trimmed = title?.trim();
  return { id, date, start, end, ...(trimmed && { title: trimmed }) };
}

function detectConflicts(next: Booking, bookings: Booking[]): Booking[] {
  const conflicts = findConflicts(next, bookings, next.id);
  if (conflicts.length > 0 || !getDemoState().simulateConflict) return conflicts;

  const range = pickForeignSlot(next, bookings, new Date());
  if (!range) {
    setDemoState({ noRoomReason: NO_ROOM_REASON });
    return [];
  }
  const foreign = { id: crypto.randomUUID(), date: next.date, ...range, title: 'Чужая бронь' };
  bookingStore.write([...bookings, foreign]);
  setDemoState({ simulateConflict: false });
  return [foreign];
}

const conflictResponse = (conflicts: Booking[]) =>
  HttpResponse.json(
    { code: 'BOOKING_CONFLICT', message: 'Это время уже занято', conflicts },
    { status: 409 },
  );

export function createHandlers({ delayMs = 0 } = {}) {
  /** Общая часть: задержка и переключатель 500, который срабатывает раньше прочих проверок. */
  const guard =
    (resolver: HttpResponseResolver<{ id: string }>): HttpResponseResolver<{ id: string }> =>
    async (info) => {
      if (delayMs > 0) await delay(delayMs);
      if (getDemoState().simulateServerError) {
        return HttpResponse.json(
          { code: 'INTERNAL_ERROR', message: 'Внутренняя ошибка сервера' },
          { status: 500 },
        );
      }
      return resolver(info);
    };

  return [
    http.get(
      '*/api/bookings',
      guard(({ request }) => {
        const date = new URL(request.url).searchParams.get('date') ?? '';
        if (!isValidDate(date)) return validationFailed({ date: 'Укажите существующую дату' });
        const ofDay = bookingStore
          .read()
          .filter((booking) => booking.date === date)
          .sort((a, b) => a.start.localeCompare(b.start));
        return HttpResponse.json(ofDay);
      }),
    ),

    http.post(
      '*/api/bookings',
      guard(async ({ request }) => {
        const body = draftSchema.safeParse(await readBody(request));
        if (!body.success) return malformed();
        const next = toBooking(crypto.randomUUID(), body.data);
        const errors = validateCreate(next, new Date());
        if (errors.length > 0) return rulesFailed(errors);

        const bookings = bookingStore.read();
        const conflicts = detectConflicts(next, bookings);
        if (conflicts.length > 0) return conflictResponse(conflicts);
        bookingStore.write([...bookings, next]);
        return HttpResponse.json(next, { status: 201 });
      }),
    ),

    http.patch(
      '*/api/bookings/:id',
      guard(async ({ request, params }) => {
        // Тело читаем до хранилища, чтобы между чтением и записью не было await.
        const raw = await readBody(request);
        const bookings = bookingStore.read();
        const current = bookings.find((booking) => booking.id === params.id);
        if (!current) return notFound();

        const body = changesSchema.safeParse(raw);
        if (!body.success) return malformed();
        const next = toBooking(current.id, { ...current, ...body.data });
        const errors = validateUpdate(current, next, new Date());
        if (errors.length > 0) return rulesFailed(errors);

        const conflicts = detectConflicts(next, bookings);
        if (conflicts.length > 0) return conflictResponse(conflicts);
        bookingStore.write(bookings.map((booking) => (booking.id === next.id ? next : booking)));
        return HttpResponse.json(next);
      }),
    ),

    http.delete(
      '*/api/bookings/:id',
      guard(({ params }) => {
        const bookings = bookingStore.read();
        const current = bookings.find((booking) => booking.id === params.id);
        if (!current) return notFound();
        const errors = validateDelete(current, new Date());
        if (errors.length > 0) return rulesFailed(errors);
        bookingStore.write(bookings.filter((booking) => booking !== current));
        return new HttpResponse(null, { status: 204 });
      }),
    ),
  ];
}
