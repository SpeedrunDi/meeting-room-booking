// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { bookingStore } from '../../mocks/storage';
import {
  button,
  dialog,
  endSelect,
  open,
  requests,
  server,
  startSelect,
  titleInput,
  TODAY,
  setupAppEnvironment,
} from './helpers';

setupAppEnvironment();

describe('правка и удаление', () => {
  it('правка предстоящей брони', async () => {
    const { user } = await open();
    await user.click(button('Изменить брони 15:00–16:00'));
    await user.selectOptions(endSelect(), '16:30');
    await user.clear(titleInput());
    await user.click(button('Сохранить'));
    expect(await screen.findByText('Изменения сохранены: 15:00–16:30')).toBeInTheDocument();
    expect(bookingStore.read().find((booking) => booking.id === 'u')).toEqual({
      id: 'u',
      date: TODAY,
      start: '15:00',
      end: '16:30',
    });
  });

  it('у идущей брони меняется только конец', async () => {
    const { user } = await open();
    await user.click(button('Изменить конец брони 12:00–13:00'));
    expect(startSelect()).toBeDisabled();
    expect(titleInput()).toHaveAttribute('readonly');
    expect(titleInput()).toHaveValue('Созвон');
    expect(endSelect()).toHaveFocus();
    await user.selectOptions(endSelect(), '13:30');
    await user.click(button('Сохранить'));
    expect(await screen.findByText('Изменения сохранены: 12:00–13:30')).toBeInTheDocument();
  });

  it('удаление с подтверждением', async () => {
    const { user } = await open();
    await user.click(button('Удалить бронь 15:00–16:00'));
    await user.click(within(dialog()).getByRole('button', { name: 'Оставить' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(requests).not.toContain('DELETE');
    await user.click(button('Удалить бронь 15:00–16:00'));
    await user.click(within(dialog()).getByRole('button', { name: 'Удалить' }));
    expect(await screen.findByText('Бронь удалена: 15:00–16:00')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /15:00–16:00/ })).not.toBeInTheDocument();
  });

  it('ошибка удаления показывается у брони', async () => {
    server.use(http.delete('*/api/bookings/:id', () => HttpResponse.error()));
    const { user } = await open();
    await user.click(button('Удалить бронь 15:00–16:00'));
    await user.click(within(dialog()).getByRole('button', { name: 'Удалить' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось удалить бронь');
  });

  it('смена даты с несохранённой правкой требует подтверждения', async () => {
    const { user } = await open();
    await user.click(button('Изменить брони 15:00–16:00'));
    await user.type(titleInput(), ' 2');
    await user.click(button('Следующий день'));
    await user.click(within(dialog()).getByRole('button', { name: 'Продолжить правку' }));
    expect(screen.getByLabelText('Дата')).toHaveValue(TODAY);
    expect(titleInput()).toHaveValue('Демо 2');
    await user.click(button('Следующий день'));
    await user.click(within(dialog()).getByRole('button', { name: 'Отменить изменения' }));
    expect(screen.getByLabelText('Дата')).toHaveValue('2026-12-23');
    expect(screen.getByRole('heading', { name: 'Новая бронь' })).toBeInTheDocument();
  });

  it('без изменений дата меняется сразу', async () => {
    const { user } = await open();
    await user.click(button('Изменить брони 15:00–16:00'));
    await user.click(button('Следующий день'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Новая бронь' })).toBeInTheDocument();
  });
});
