import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BookingDraft } from '../domain/types';
import { createBooking, deleteBooking, getBookings, updateBooking } from './client';

export const bookingsKey = (date: string) => ['bookings', date] as const;

export function useBookings(date: string) {
  return useQuery({
    queryKey: bookingsKey(date),
    queryFn: ({ signal }) => getBookings(date, signal),
  });
}

/** После любой мутации список мог измениться: при ошибке результат неизвестен или кэш устарел. */
function useRefreshList() {
  const queryClient = useQueryClient();
  return (date: string) => queryClient.invalidateQueries({ queryKey: bookingsKey(date) });
}

export function useCreateBooking() {
  const refresh = useRefreshList();
  return useMutation({
    mutationFn: (draft: BookingDraft) => createBooking(draft),
    onSettled: (_data, _error, draft) => refresh(draft.date),
  });
}

export function useUpdateBooking() {
  const refresh = useRefreshList();
  return useMutation({
    mutationFn: ({ id, changes }: { id: string; date: string; changes: Partial<BookingDraft> }) =>
      updateBooking(id, changes),
    onSettled: (_data, _error, { date }) => refresh(date),
  });
}

export function useDeleteBooking() {
  const refresh = useRefreshList();
  return useMutation({
    mutationFn: ({ id }: { id: string; date: string }) => deleteBooking(id),
    onSettled: (_data, _error, { date }) => refresh(date),
  });
}
