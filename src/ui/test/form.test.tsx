// @vitest-environment jsdom
import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { setDemoState } from '../../mocks/demo-state';
import { bookingStore } from '../../mocks/storage';
import {
  button,
  endSelect,
  holdResponses,
  open,
  passTime,
  sent,
  setTime,
  startSelect,
  titleInput,
  TODAY,
  setupAppEnvironment,
} from './helpers';

setupAppEnvironment();

describe('форма', () => {
  it('промежуток подставляет время и переносит фокус', async () => {
    const { user } = await open();
    await user.click(button(/Свободно 13:00–15:00/));
    expect(startSelect()).toHaveValue('13:00');
    expect(endSelect()).toHaveValue('13:30');
    expect(startSelect()).toHaveFocus();
  });

  it('создание брони', async () => {
    const { user } = await open();
    await user.selectOptions(startSelect(), '16:00');
    expect(endSelect()).toHaveValue('16:30');
    await user.type(titleInput(), 'Ретро');
    await user.click(button('Забронировать'));
    expect(await screen.findByText('Бронь создана: 16:00–16:30')).toBeInTheDocument();
    expect(button('Изменить бронь 16:00–16:30')).toBeInTheDocument();
    expect(titleInput()).toHaveValue('');
  });

  it('недоступные варианты помечены, конец следует за началом', async () => {
    const { user } = await open();
    expect(screen.getByRole('option', { name: '09:00 — прошло' })).toBeDisabled();
    expect(screen.getByRole('option', { name: '15:00 — занято' })).toBeDisabled();
    await user.selectOptions(startSelect(), '13:00');
    await user.selectOptions(endSelect(), '14:00');
    await user.selectOptions(startSelect(), '13:30');
    expect(endSelect()).toHaveValue('14:00');
    await user.selectOptions(startSelect(), '16:00');
    expect(endSelect()).toHaveValue('16:30');
  });

  it('пустая форма не отправляется, ошибки у полей', async () => {
    const { user } = await open();
    await user.click(button('Забронировать'));
    await waitFor(() => expect(startSelect()).toHaveFocus());
    expect(startSelect()).toBeInvalid();
    expect(startSelect()).toHaveAccessibleDescription('Укажите время');
    expect(sent('POST')).toHaveLength(0);
  });

  it('выбранное время, ставшее прошедшим, остаётся выбранным', async () => {
    const { user } = await open();
    await user.selectOptions(startSelect(), '13:00');
    setTime(13, 5);
    await user.click(button('Забронировать'));
    expect(await screen.findByText('Нельзя бронировать прошедшее время')).toBeInTheDocument();
    passTime(13, 5);
    expect(startSelect()).toHaveValue('13:00');
    expect(screen.getByRole('option', { name: '13:00 — прошло' })).toBeDisabled();
    expect(sent('POST')).toHaveLength(0);
  });

  it('двойной клик даёт один POST', async () => {
    const release = holdResponses('post');
    const { user } = await open();
    await user.selectOptions(startSelect(), '16:00');
    await user.dblClick(button('Забронировать'));
    expect(button('Сохраняем…')).toHaveAttribute('aria-disabled', 'true');
    release();
    await screen.findByText('Бронь создана: 16:00–16:30');
    expect(sent('POST')).toHaveLength(1);
  });

  it.each([
    ['не прошла проверку полей', false, 'Укажите время'],
    ['получила 409', true, /Время занято/],
  ])('сообщение об успехе исчезает, если следующая отправка %s', async (_name, conflict, error) => {
    const { user } = await open();
    await user.selectOptions(startSelect(), '16:00');
    await user.click(button('Забронировать'));
    const success = await screen.findByText('Бронь создана: 16:00–16:30');
    expect(success).toHaveRole('status');

    if (conflict) {
      setDemoState({ simulateConflict: true });
      await user.selectOptions(startSelect(), '17:00');
    }
    await user.click(button('Забронировать'));
    expect((await screen.findAllByText(error)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Бронь создана/)).not.toBeInTheDocument();
    // Область остаётся в DOM: очищается только текст.
    expect(success).toBeInTheDocument();
    expect(success).toBeEmptyDOMElement();
  });

  it('после 500 данные остаются, кнопка снова активна', async () => {
    const { user } = await open();
    await user.selectOptions(startSelect(), '16:00');
    await user.type(titleInput(), 'Ретро');
    setDemoState({ simulateServerError: true });
    await user.click(button('Забронировать'));
    await waitFor(() => expect(screen.getByText(/Не удалось обновить список/)).toBeInTheDocument());
    await waitFor(() => expect(button('Забронировать')).toHaveAttribute('aria-disabled', 'false'));
    expect(startSelect()).toHaveValue('16:00');
    expect(endSelect()).toHaveValue('16:30');
    expect(titleInput()).toHaveValue('Ретро');
    expect(screen.getByRole('list')).toBeInTheDocument();
  });

  it('обновление списка не сбрасывает ввод', async () => {
    const { user, client } = await open();
    await user.selectOptions(startSelect(), '16:00');
    await user.type(titleInput(), 'Ретро');
    bookingStore.write([{ id: 'n', date: TODAY, start: '16:00', end: '17:00' }]);
    await act(() => client.invalidateQueries());
    expect(await screen.findByRole('option', { name: '16:00 — занято' })).toBeDisabled();
    expect(startSelect()).toHaveValue('16:00');
    expect(titleInput()).toHaveValue('Ретро');
  });
});
