import { bookingListSchema } from '../api/schemas';
import type { Booking } from '../domain/types';
import { createSeedBookings } from './seed';

export const STORAGE_KEY = 'meeting-room-booking:bookings';

// Заполняется, только когда localStorage недоступен (запрещён или переполнен).
let memory: Booking[] | null = null;

function write(bookings: Booking[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bookings));
    memory = null;
  } catch {
    memory = bookings;
  }
}

function parse(raw: string): Booking[] | undefined {
  try {
    return bookingListSchema.safeParse(JSON.parse(raw)).data;
  } catch {
    return undefined;
  }
}

function reset(): Booking[] {
  const seed = createSeedBookings(new Date());
  write(seed);
  return seed;
}

function read(): Booking[] {
  if (memory) return memory;
  let raw: string | null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return (memory = createSeedBookings(new Date()));
  }
  return (raw === null ? undefined : parse(raw)) ?? reset();
}

export const bookingStore = { read, write, reset };
