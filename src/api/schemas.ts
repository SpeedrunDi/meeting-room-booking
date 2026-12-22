import { z } from 'zod';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const bookingSchema = z.object({
  id: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  start: time,
  end: time,
  title: z.string().optional(),
});

export const bookingListSchema = z.array(bookingSchema);

export const conflictBodySchema = z.object({
  code: z.string(),
  message: z.string(),
  conflicts: bookingListSchema,
});

export const validationBodySchema = z.object({
  code: z.string(),
  message: z.string(),
  fieldErrors: z
    .object({
      date: z.string().optional(),
      start: z.string().optional(),
      end: z.string().optional(),
      title: z.string().optional(),
    })
    .optional(),
  formError: z.string().optional(),
});

export const notFoundBodySchema = z.object({
  code: z.literal('BOOKING_NOT_FOUND'),
  message: z.string(),
});

export type FieldErrors = NonNullable<z.infer<typeof validationBodySchema>['fieldErrors']>;
