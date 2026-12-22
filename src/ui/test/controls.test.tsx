// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { bookingStore } from '../../mocks/storage';
import {
  button,
  endSelect,
  heading,
  open,
  setupAppEnvironment,
  startSelect,
  titleInput,
} from './helpers';

setupAppEnvironment();

const conflictBox = () => screen.getByRole('checkbox', { name: 'Имитировать чужую бронь' });
const errorBox = () => screen.getByRole('checkbox', { name: 'Имитировать ошибку сервера' });
const openPanel = (user: Awaited<ReturnType<typeof open>>['user']) =>
  user.click(screen.getByText('Демо-режим: проверка ошибок сервера'));

describe('управление', () => {
  it('ввод даты открывает её брони', async () => {
    bookingStore.write([
      { id: 't', date: '2026-12-25', start: '10:00', end: '11:00', title: 'Итоги' },
    ]);
    await open();
    fireEvent.change(screen.getByLabelText('Дата'), { target: { value: '2026-12-25' } });
    expect(await screen.findByText('Итоги')).toBeInTheDocument();
    expect(screen.getByLabelText('Дата')).toHaveValue('2026-12-25');
    expect(screen.getByText(/пятница, 25 декабря/)).toBeInTheDocument();
  });

  it('«Отменить правку» возвращает пустую форму и фокус на заголовок', async () => {
    const { user } = await open();
    await user.click(button('Изменить брони 15:00–16:00'));
    await user.type(titleInput(), ' 2');
    await user.click(button('Отменить правку'));
    expect(heading('Новая бронь')).toHaveFocus();
    expect(startSelect()).toHaveValue('');
    expect(endSelect()).toHaveValue('');
    expect(titleInput()).toHaveValue('');
  });
});

describe('переключатели демо-панели', () => {
  it('чужая бронь: 409, переключатель выключается сам', async () => {
    const { user } = await open();
    await openPanel(user);
    await user.click(conflictBox());
    expect(conflictBox()).toBeChecked();
    await user.selectOptions(startSelect(), '16:00');
    await user.click(button('Забронировать'));
    expect(await screen.findByText(/Время занято: 16:00–16:30/)).toBeInTheDocument();
    expect(conflictBox()).not.toBeChecked();
  });

  it('ошибка сервера: включение и выключение', async () => {
    const { user } = await open();
    await openPanel(user);
    await user.click(errorBox());
    expect(errorBox()).toBeChecked();
    await user.selectOptions(startSelect(), '16:00');
    await user.click(button('Забронировать'));
    await waitFor(() =>
      expect(screen.getByText('Ошибка сервера. Попробуйте ещё раз', { selector: 'div' })).toHaveFocus(),
    );
    await user.click(errorBox());
    expect(errorBox()).not.toBeChecked();
    await user.click(button('Забронировать'));
    expect(await screen.findByText('Бронь создана: 16:00–16:30')).toBeInTheDocument();
  });

  it('нет места для чужой брони: пояснение, переключатель остаётся', async () => {
    const { user } = await open();
    await openPanel(user);
    await user.click(conflictBox());
    await user.click(button('Изменить брони 15:00–16:00'));
    await user.selectOptions(endSelect(), '15:45');
    await user.click(button('Сохранить'));
    expect(await screen.findByText(/Изменения сохранены/)).toBeInTheDocument();
    const panel = screen.getByRole('group');
    expect(within(panel).getByText(/Нет свободного времени для чужой брони/)).toBeInTheDocument();
    expect(conflictBox()).toBeChecked();
  });
});
