import { useState } from 'react';
import { useDeleteBooking } from '../api/hooks';
import type { Booking } from '../domain/types';
import { formatRange } from './format';
import { describeAlreadyDeleted, describeDeleteError, isNotFound } from './submit-errors';

type Result =
  | { kind: 'deleted' | 'alreadyDeleted'; booking: Booking }
  | { kind: 'failed'; booking: Booking; message: string };

/** Удаление и его результат. onGone вызывается, когда брони больше нет. */
export function useDeletion(listFailed: boolean, onGone: (booking: Booking) => void) {
  const mutation = useDeleteBooking();
  const [result, setResult] = useState<Result | null>(null);

  const run = async (booking: Booking) => {
    setResult(null);
    try {
      await mutation.mutateAsync({ id: booking.id, date: booking.date });
      setResult({ kind: 'deleted', booking });
    } catch (error) {
      if (!isNotFound(error)) {
        setResult({ kind: 'failed', booking, message: describeDeleteError(error, booking) });
        return;
      }
      setResult({ kind: 'alreadyDeleted', booking });
    }
    onGone(booking);
  };

  let notice = '';
  if (result?.kind === 'deleted') notice = `Бронь удалена: ${formatRange(result.booking)}`;
  if (result?.kind === 'alreadyDeleted') {
    notice = describeAlreadyDeleted(result.booking, listFailed);
  }

  return {
    run,
    notice,
    error:
      result?.kind === 'failed'
        ? { id: result.booking.id, message: result.message }
        : undefined,
    pendingId: mutation.isPending ? mutation.variables.id : undefined,
    reset: () => setResult(null),
  };
}
