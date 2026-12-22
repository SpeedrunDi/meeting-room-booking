import { describe, expect, it } from 'vitest';
import { ApiError, type ApiErrorInfo } from '../api/api-error';
import type { Booking } from '../domain/types';
import {
  describeAlreadyDeleted,
  describeDeleteError,
  describeSubmitError,
} from './submit-errors';

const booking: Booking = { id: 'a', date: '2026-12-22', start: '14:00', end: '14:30' };
const apiError = (info: ApiErrorInfo, message = 'Сообщение') => new ApiError(info, message);
const create = { editing: false, listFailed: false };

describe('ошибки отправки', () => {
  it.each([
    [false, 'Список обновлён'],
    [true, 'Обновить список не удалось'],
  ])('409, список не обновился: %s', (listFailed, text) => {
    const error = apiError({
      kind: 'conflict',
      conflicts: [{ ...booking, title: 'Чужая бронь' }, booking],
    });
    expect(describeSubmitError(error, { editing: false, listFailed }).formError).toBe(
      `Время занято: 14:00–14:30 «Чужая бронь», 14:00–14:30. ${text}, выберите другое время`,
    );
  });

  it.each<[string, ApiErrorInfo, string | undefined]>([
    ['только поля', { kind: 'validation', fieldErrors: { start: 'x' } }, undefined],
    ['дата — над формой', { kind: 'validation', fieldErrors: { date: 'Дата' } }, 'Дата'],
    ['общая ошибка', { kind: 'validation', fieldErrors: {}, formError: 'Общая' }, 'Общая'],
    ['ничего нет', { kind: 'validation', fieldErrors: {} }, 'Сообщение'],
    ['500', { kind: 'unknown', status: 500 }, 'Сообщение'],
  ])('%s', (_name, info, formError) => {
    expect(describeSubmitError(apiError(info), create).formError).toBe(formError);
  });

  it.each([
    [false, 'Бронь могла сохраниться'],
    [true, 'Изменения могли сохраниться'],
  ])('обрыв сети, правка: %s', (editing, text) => {
    const error = apiError({ kind: 'network' });
    expect(describeSubmitError(error, { editing, listFailed: false }).formError).toContain(text);
  });

  it('посторонняя ошибка не показывает технический текст', () => {
    expect(describeSubmitError(new TypeError('boom'), create).formError).toBe(
      'Не удалось сохранить бронь',
    );
  });
});

describe('ошибки удаления', () => {
  it('при обрыве сети результат неизвестен', () => {
    expect(describeDeleteError(apiError({ kind: 'network' }), booking)).toContain(
      'могла удалиться',
    );
  });

  it.each([
    ['формы', 'Бронь завершена', 'Бронь завершена'],
    ['сообщение, если общей ошибки нет', undefined, 'Сообщение'],
  ])('422 на удаление: ошибка %s', (_name, formError, expected) => {
    const error = apiError({ kind: 'validation', fieldErrors: {}, formError });
    expect(describeDeleteError(error, booking)).toBe(
      `Не удалось удалить бронь 14:00–14:30. ${expected}`,
    );
  });

  it('уже удалённая бронь', () => {
    expect(describeAlreadyDeleted(booking, false)).toBe(
      'Брони 14:00–14:30 уже нет: её удалили раньше. Список обновлён',
    );
  });
});
