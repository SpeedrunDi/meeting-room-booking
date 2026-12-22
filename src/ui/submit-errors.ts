import { ApiError } from '../api/api-error';
import type { Booking } from '../domain/types';
import { formatRange } from './format';

export interface SubmitFailure {
  formError?: string;
  fieldErrors: { start?: string; end?: string; title?: string };
}

interface Context {
  editing: boolean;
  /** Список после ошибки обновить не удалось: нельзя утверждать обратное. */
  listFailed: boolean;
}

export function conflictSummary(conflicts: readonly Booking[]): string {
  const list = conflicts.map(
    (booking) => formatRange(booking) + (booking.title ? ` «${booking.title}»` : ''),
  );
  return `Время занято: ${list.join(', ')}`;
}

export const isNotFound = (error: unknown) =>
  error instanceof ApiError && error.info.kind === 'notFound';

const general = (formError: string): SubmitFailure => ({ formError, fieldErrors: {} });

export function describeSubmitError(error: unknown, context: Context): SubmitFailure {
  if (!(error instanceof ApiError)) return general('Не удалось сохранить бронь');
  const { info, message } = error;

  switch (info.kind) {
    case 'conflict': {
      const list = context.listFailed ? 'Обновить список не удалось' : 'Список обновлён';
      return general(`${conflictSummary(info.conflicts)}. ${list}, выберите другое время`);
    }
    case 'validation': {
      const { date, start, end, title } = info.fieldErrors;
      const formError = [info.formError, date].filter(Boolean).join('. ');
      const hasFields = Boolean(start ?? end ?? title);
      return {
        formError: formError || (hasFields ? undefined : message),
        fieldErrors: { start, end, title },
      };
    }
    case 'network': {
      const saved = context.editing ? 'Изменения могли сохраниться' : 'Бронь могла сохраниться';
      return general(`${message}. ${saved}: сверьтесь со списком, прежде чем отправлять снова`);
    }
    default:
      return general(message);
  }
}

export function describeDeleteError(error: unknown, booking: Booking): string {
  const reason = error instanceof ApiError ? error.message : 'Попробуйте ещё раз';
  const unsure =
    error instanceof ApiError && error.info.kind === 'network'
      ? '. Бронь могла удалиться: сверьтесь со списком'
      : '';
  return `Не удалось удалить бронь ${formatRange(booking)}. ${reason}${unsure}`;
}

export function describeAlreadyDeleted(booking: Booking, listFailed: boolean): string {
  const list = listFailed ? 'Обновить список не удалось' : 'Список обновлён';
  return `Брони ${formatRange(booking)} уже нет: её удалили раньше. ${list}`;
}
