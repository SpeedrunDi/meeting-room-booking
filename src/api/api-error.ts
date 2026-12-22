import type { Booking } from '../domain/types';
import type { FieldErrors } from './schemas';

export type ApiErrorInfo =
  | { kind: 'conflict'; conflicts: Booking[] }
  | { kind: 'validation'; fieldErrors: FieldErrors; formError?: string }
  | { kind: 'notFound' }
  | { kind: 'network' }
  | { kind: 'unknown'; status?: number };

export class ApiError extends Error {
  /** Дискриминированное объединение: проверка info.kind открывает поля этого вида. */
  readonly info: ApiErrorInfo;

  constructor(info: ApiErrorInfo, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'ApiError';
    this.info = info;
  }
}
