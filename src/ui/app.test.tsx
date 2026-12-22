// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../api/query-client';
import type { Booking } from '../domain/types';
import { DemoPanel } from '../mocks/demo-panel';
import { resetDemoState, setDemoState } from '../mocks/demo-state';
import { createHandlers } from '../mocks/handlers';
import { bookingStore } from '../mocks/storage';
import { App } from './app';

const TODAY = '2026-12-22';
const ongoing: Booking = { id: 'o', date: TODAY, start: '12:00', end: '13:00', title: 'Созвон' };
const upcoming: Booking = { id: 'u', date: TODAY, start: '15:00', end: '16:00', title: 'Демо' };
const finished: Booking = { id: 'f', date: TODAY, start: '09:00', end: '10:00' };

const server = setupServer(...createHandlers());
let requests: string[] = [];

beforeAll(() => {
  // jsdom не реализует модальный dialog: достаточно атрибута open и события close.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
  server.listen({ onUnhandledFrame: 'error' });
  server.events.on('request:start', ({ request }) => requests.push(request.method));
});
afterAll(() => server.close());
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 22, 12, 10));
  bookingStore.write([finished, ongoing, upcoming]);
  requests = [];
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
  vi.useRealTimers();
  resetDemoState();
  localStorage.clear();
});

function setup() {
  const client = createQueryClient();
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={client}>
      <App demoPanel={<DemoPanel />} />
    </QueryClientProvider>,
  );
  return { user, client };
}

async function open() {
  const context = setup();
  await screen.findByRole('list');
  return context;
}

const startSelect = () => screen.getByRole('combobox', { name: 'Начало' });
const endSelect = () => screen.getByRole('combobox', { name: 'Конец' });
const titleInput = () => screen.getByRole('textbox', { name: /Название/ });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const dialog = () => screen.getByRole('dialog');
const posts = () => requests.filter((method) => method === 'POST');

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
    expect(screen.getByText('Свободно 10:00–12:00, забронировать нельзя')).toBeInTheDocument();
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
    vi.setSystemTime(new Date(2026, 11, 22, 17, 31));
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
    vi.setSystemTime(new Date(2026, 11, 23, 0, 1));
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(screen.getByLabelText('Дата')).toHaveValue(TODAY);
    // Уже открытая форма не исчезает вместе с вводом, но все варианты помечены.
    expect(screen.getByRole('option', { name: '17:30 — прошло' })).toBeDisabled();
  });

  it('ошибка списка и повтор', async () => {
    setDemoState({ simulateServerError: true });
    const { user } = setup();
    expect(await screen.findByRole('alert')).toHaveTextContent('неожиданный ответ');
    setDemoState({ simulateServerError: false });
    await user.click(button('Повторить'));
    expect(await screen.findByRole('list')).toBeInTheDocument();
  });
});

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
    expect(button('Изменить брони 16:00–16:30')).toBeInTheDocument();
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
    expect(startSelect()).toBeInvalid();
    expect(posts()).toHaveLength(0);
  });

  it('выбранное время, ставшее прошедшим, остаётся выбранным', async () => {
    const { user } = await open();
    await user.selectOptions(startSelect(), '13:00');
    vi.setSystemTime(new Date(2026, 11, 22, 13, 5));
    await user.click(button('Забронировать'));
    expect(await screen.findByText('Нельзя бронировать прошедшее время')).toBeInTheDocument();
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(startSelect()).toHaveValue('13:00');
    expect(screen.getByRole('option', { name: '13:00 — прошло' })).toBeDisabled();
    expect(posts()).toHaveLength(0);
  });

  it('двойной клик даёт один POST', async () => {
    server.use(...createHandlers({ delayMs: 50 }));
    const { user } = await open();
    await user.selectOptions(startSelect(), '16:00');
    await user.dblClick(button('Забронировать'));
    expect(button('Сохраняем…')).toBeDisabled();
    await screen.findByText('Бронь создана: 16:00–16:30');
    expect(posts()).toHaveLength(1);
  });

  it('после 500 данные остаются, кнопка снова активна', async () => {
    const { user } = await open();
    await user.selectOptions(startSelect(), '16:00');
    await user.type(titleInput(), 'Ретро');
    setDemoState({ simulateServerError: true });
    await user.click(button('Забронировать'));
    await waitFor(() => expect(button('Забронировать')).toBeEnabled());
    expect(screen.getByText(/Не удалось обновить список/)).toBeInTheDocument();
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

describe('демо-панель и футер', () => {
  it('сброс демо-данных перезапрашивает список', async () => {
    bookingStore.write([]);
    const { user } = await open();
    await user.click(screen.getByText('Сбросить демо-данные'));
    expect(await screen.findByRole('button', { name: /Изменить конец/ })).toBeInTheDocument();
  });

  it('ссылка на портфолио и картинка', async () => {
    await open();
    const link = screen.getByRole('link', { name: /Разработано\s*Аманкелди Кыдыралиев/ });
    expect(link).toHaveAttribute('href', 'https://speedrunby.pages.dev/');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener');
    expect(link.querySelector('img')).toHaveAttribute('src', '/claude-architect-pro-112.webp');
  });
});
