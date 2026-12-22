export interface Booking {
  id: string;
  date: string; // YYYY-MM-DD
  start: string; // HH:mm
  end: string; // HH:mm
  title?: string;
}

export type BookingDraft = Omit<Booking, 'id'>;

export type TimeRange = Pick<Booking, 'start' | 'end'>;

export type BookingSlot = Pick<Booking, 'date' | 'start' | 'end'>;

export type BookingStatus = 'upcoming' | 'ongoing' | 'finished';

export type ValidationCode =
  | 'INVALID_DATE'
  | 'INVALID_TIME'
  | 'OUTSIDE_WORKDAY'
  | 'END_NOT_AFTER_START'
  | 'NOT_ON_STEP'
  | 'TOO_SHORT'
  | 'TOO_LONG'
  | 'IN_PAST'
  | 'END_IN_PAST'
  | 'START_LOCKED'
  | 'TITLE_LOCKED'
  | 'DATE_LOCKED'
  | 'BOOKING_FINISHED';

export interface ValidationError {
  code: ValidationCode;
  field: 'date' | 'start' | 'end' | 'title' | 'form';
  message: string;
}
