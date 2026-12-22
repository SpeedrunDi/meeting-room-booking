import { useRef, useState } from 'react';
import { useDeleteBooking } from '../api/hooks';
import type { Booking } from '../domain/types';
import {
  bookingLabel,
  describeAlreadyDeleted,
  describeDeleteError,
  isNotFound,
} from './submit-errors';

type Result =
  | { kind: 'deleted' | 'alreadyDeleted'; booking: Booking }
  | { kind: 'failed'; booking: Booking; error: unknown };

/** Удаление и его результат, по одному за раз. onGone вызывается, когда брони больше нет. */
export function useDeletion(
  listFailed: boolean,
  shownDate: string,
  onGone: (booking: Booking) => void,
) {
  const mutation = useDeleteBooking();
  const [result, setResult] = useState<Result | null>(null);

  // Ref, а не isPending: второй запуск не должен пройти и до перерисовки.
  const running = useRef(false);

  const run = async (booking: Booking) => {
    if (running.current) return;
    running.current = true;
    setResult(null);
    try {
      await mutation.mutateAsync({ id: booking.id, date: booking.date });
      setResult({ kind: 'deleted', booking });
    } catch (error) {
      if (!isNotFound(error)) {
        setResult({ kind: 'failed', booking, error });
        return;
      }
      setResult({ kind: 'alreadyDeleted', booking });
    } finally {
      running.current = false;
    }
    onGone(booking);
  };

  let notice = '';
  if (result?.kind === 'deleted') {
    notice = `Бронь удалена: ${bookingLabel(result.booking, shownDate)}`;
  }
  if (result?.kind === 'alreadyDeleted') {
    notice = describeAlreadyDeleted(result.booking, listFailed, shownDate);
  }

  return {
    run,
    /** Показанный сейчас результат: передать в dismiss, чтобы убрать именно его. */
    result,
    /** Убирает увиденный результат; пришедший после этого остаётся. */
    dismiss: (seen: Result | null) =>
      setResult((current) => (current === seen ? null : current)),
    notice,
    error:
      result?.kind === 'failed'
        ? {
            id: result.booking.id,
            message: describeDeleteError(result.error, result.booking, shownDate),
          }
        : undefined,
    pendingId: mutation.isPending ? mutation.variables.id : undefined,
  };
}
