// @vitest-environment jsdom
import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { bookingStore } from '../../mocks/storage';
import {
  button,
  dialog,
  endSelect,
  heading,
  open,
  removeFromStore,
  sent,
  startSelect,
  titleInput,
  setupAppEnvironment,
} from './helpers';

setupAppEnvironment();

const GONE = /Этой брони уже нет/;
const titles = () => bookingStore.read().map((booking) => booking.title);

describe('бронь удалена, пока её правили', () => {
  it('404 при сохранении: ввод остаётся, можно сохранить как новую', async () => {
    const { user } = await open();
    await user.click(button('Изменить бронь 15:00–16:00'));
    await user.type(titleInput(), ' 2');
    removeFromStore('u');
    await user.click(button('Сохранить'));
    expect(await screen.findByText(GONE)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(GONE).parentElement).toHaveFocus());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(startSelect()).toHaveValue('15:00');
    expect(titleInput()).toHaveValue('Демо 2');

    await user.click(button('Сохранить как новую бронь'));
    expect(await screen.findByText('Бронь создана: 15:00–16:00')).toBeInTheDocument();
    expect(sent('POST')).toHaveLength(1);
    expect(titles()).toContain('Демо 2');
  });

  it('прошедшее начало: название сохраняется, время выбирают заново', async () => {
    const { user } = await open();
    await user.click(button('Изменить конец брони 12:00–13:00'));
    removeFromStore('o');
    await user.click(button('Сохранить'));
    expect(await screen.findByText('Прежнее время уже прошло, выберите новое.')).toBeInTheDocument();
    expect(startSelect()).toHaveValue('');
    expect(startSelect()).toBeEnabled();
    expect(endSelect()).toHaveValue('');
    expect(titleInput()).toHaveValue('Созвон');
    expect(titleInput()).not.toHaveAttribute('readonly');
  });

  it('пропала при фоновом обновлении: сообщение до отправки', async () => {
    const { user, client } = await open();
    await user.click(button('Изменить бронь 15:00–16:00'));
    removeFromStore('u');
    await act(() => client.invalidateQueries());
    expect(await screen.findByRole('alert')).toHaveTextContent(GONE);
    expect(button('Сохранить как новую бронь')).toBeInTheDocument();
    expect(sent('PATCH')).toHaveLength(0);
  });

  it('404 при удалении — не «не удалось удалить»', async () => {
    const { user } = await open();
    removeFromStore('u');
    await user.click(button('Удалить бронь 15:00–16:00'));
    await user.click(within(dialog()).getByRole('button', { name: 'Удалить' }));
    expect(
      await screen.findByText('Брони 15:00–16:00 уже нет: её удалили раньше. Список обновлён'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Не удалось удалить/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /15:00–16:00/ })).not.toBeInTheDocument();
    await waitFor(() => expect(heading('Расписание на день')).toHaveFocus());
  });

  it('удаление своей рукой не выглядит пропажей', async () => {
    const { user } = await open();
    await user.click(button('Изменить бронь 15:00–16:00'));
    await user.click(button('Удалить бронь 15:00–16:00'));
    await user.click(within(dialog()).getByRole('button', { name: 'Удалить' }));
    expect(await screen.findByText('Бронь удалена: 15:00–16:00')).toBeInTheDocument();
    expect(screen.queryByText(GONE)).not.toBeInTheDocument();
    expect(heading('Новая бронь')).toBeInTheDocument();
    expect(heading('Расписание на день')).toHaveFocus();
  });
});
