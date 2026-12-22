// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { setDemoState } from '../../mocks/demo-state';
import { bookingStore } from '../../mocks/storage';
import {
  button,
  open,
  passTime,
  setTime,
  setup,
  TODAY,
  upcoming,
  setupAppEnvironment,
} from './helpers';

setupAppEnvironment();

describe('лента дня', () => {
  it('показывает загрузку, затем брони со статусами и действиями', async () => {
    setup();
    expect(screen.getByText('Загружаем брони…')).toBeInTheDocument();
    const items = within(await screen.findByRole('list')).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('09:00–10:00 Завершена');
    expect(items[0]).toHaveTextContent('Без названия');
    expect(within(items[0]!).queryByRole('button')).not.toBeInTheDocument();
    expect(button('Изменить конец брони 12:00–13:00')).toBeInTheDocument();
    expect(button('Изменить брони 15:00–16:00')).toBeInTheDocument();
    expect(screen.getByText('Свободно 10:00–12:00, забронировать нельзя: время прошло')).toBeInTheDocument();
  });

  it('пустой день', async () => {
    bookingStore.write([]);
    await open();
    expect(screen.getByText('На этот день броней нет.')).toBeInTheDocument();
  });

  it('прошедшая дата: только просмотр', async () => {
    const { user } = await open();
    await user.click(button('Предыдущий день'));
    expect(await screen.findByText(/Дата уже прошла/)).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('после 17:30 вместо формы пояснение', async () => {
    setTime(17, 31);
    await open();
    expect(screen.getByText(/не осталось/)).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('очищенная дата не ломает экран', async () => {
    const { user } = await open();
    const input = screen.getByLabelText('Дата');
    await user.clear(input);
    await user.tab();
    expect(input).toHaveValue(TODAY);
  });

  it('смена суток не меняет выбранную дату', async () => {
    await open();
    passTime(24, 1);
    expect(screen.getByLabelText('Дата')).toHaveValue(TODAY);
    // Уже открытая форма не исчезает вместе с вводом, но все варианты помечены.
    expect(screen.getByRole('option', { name: '17:30 — прошло' })).toBeDisabled();
  });

  it('короткий промежуток объясняет причину', async () => {
    bookingStore.write([upcoming, { id: 'n', date: TODAY, start: '16:15', end: '17:00' }]);
    await open();
    expect(
      screen.getByText('Свободно 16:00–16:15, забронировать нельзя: меньше 30 минут'),
    ).toBeInTheDocument();
  });

  it('ошибка списка и повтор', async () => {
    setDemoState({ simulateServerError: true });
    const { user } = setup();
    expect(await screen.findByRole('alert')).toHaveTextContent('Ошибка сервера');
    setDemoState({ simulateServerError: false });
    await user.click(button('Повторить'));
    expect(await screen.findByRole('list')).toBeInTheDocument();
  });
});
