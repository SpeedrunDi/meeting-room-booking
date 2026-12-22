import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BookingDraft } from '../domain/types';
import { ApiError } from './api-error';
import { createBooking, deleteBooking, getBookings, updateBooking } from './client';

export const bookingsKey = (date: string) => ['bookings', date] as const;

export function useBookings(date: string) {
  return useQuery({
    queryKey: bookingsKey(date),
    queryFn: ({ signal }) => getBookings(date, signal),
  });
}

/** Список устарел после успеха, 409, 404 и когда из-за сети результат неизвестен. */
function useRefreshList() {
  const queryClient = useQueryClient();
  return (date: string, error: Error | null) => {
    const stale =
      !error ||
      (error instanceof ApiError && ['conflict', 'notFound', 'network'].includes(error.info.kind));
    return stale ? queryClient.invalidateQueries({ queryKey: bookingsKey(date) }) : undefined;
  };
}

export function useCreateBooking() {
  const refresh = useRefreshList();
  return useMutation({
    mutationFn: (draft: BookingDraft) => createBooking(draft),
    onSettled: (_data, error, draft) => refresh(draft.date, error),
  });
}

export function useUpdateBooking() {
  const refresh = useRefreshList();
  return useMutation({
    mutationFn: ({ id, changes }: { id: string; date: string; changes: Partial<BookingDraft> }) =>
      updateBooking(id, changes),
    onSettled: (_data, error, { date }) => refresh(date, error),
  });
}

export function useDeleteBooking() {
  const refresh = useRefreshList();
  return useMutation({
    mutationFn: ({ id }: { id: string; date: string }) => deleteBooking(id),
    onSettled: (_data, error, { date }) => refresh(date, error),
  });
}
