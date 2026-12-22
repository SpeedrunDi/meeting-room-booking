// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { bookingStore } from '../../mocks/storage';
import {
  button,
  endSelect,
  heading,
  open,
  passTime,
  startSelect,
  titleInput,
  setupAppEnvironment,
} from './helpers';

setupAppEnvironment();

describe('время идёт при открытой форме', () => {
  it('бронь началась: начало и название возвращены с пояснением', async () => {
    const { user } = await open();
    await user.click(button('Изменить бронь 15:00–16:00'));
    await user.selectOptions(startSelect(), '15:30');
    await user.type(titleInput(), ' 2');
    startSelect().focus();
    passTime(15, 5);

    expect(screen.getByText(/возвращены к сохранённым/)).toBeInTheDocument();
    expect(startSelect()).toBeDisabled();
    expect(startSelect()).toHaveValue('15:00');
    expect(titleInput()).toHaveValue('Демо');
    expect(heading('Изменение брони')).toHaveFocus();

    await user.click(button('Сохранить'));
    expect(await screen.findByText(/Изменения сохранены/)).toBeInTheDocument();
    expect(bookingStore.read().find((booking) => booking.id === 'u')).toMatchObject({
      start: '15:00',
      title: 'Демо',
    });
  });

  it('без изменений начала и названия пояснение обычное', async () => {
    const { user } = await open();
    await user.click(button('Изменить бронь 15:00–16:00'));
    passTime(15, 5);
    expect(screen.getByText(/Бронь уже идёт/)).toBeInTheDocument();
    expect(screen.queryByText(/возвращены/)).not.toBeInTheDocument();
  });

  it('бронь завершилась: только просмотр, фокус не теряется', async () => {
    const { user } = await open();
    await user.click(button('Изменить конец брони 12:00–13:00'));
    expect(endSelect()).toHaveFocus();
    passTime(13, 0);
    expect(screen.getByText(/Бронь завершена/)).toBeInTheDocument();
    expect(heading('Изменение брони')).toHaveFocus();
  });

  it('кнопка брони с фокусом исчезла: фокус на заголовке ленты', async () => {
    await open();
    button('Удалить бронь 12:00–13:00').focus();
    passTime(13, 0);
    expect(heading('Расписание на день')).toHaveFocus();
  });
});
