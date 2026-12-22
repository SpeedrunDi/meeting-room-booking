// @vitest-environment jsdom
import { act, renderHook, screen, waitFor, within } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { http } from 'msw/http';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { createQueryClient } from '../../api/query-client';
import type { Booking } from '../../domain/types';
import { bookingStore } from '../../mocks/storage';
import { useDeletion } from '../use-deletion';
import {
  button,
  dialog,
  endSelect,
  heading,
  holdResponses,
  open,
  removeFromStore,
  sent,
  server,
  startSelect,
  titleInput,
  TODAY,
  upcoming,
  setupAppEnvironment,
} from './helpers';

setupAppEnvironment();

const other: Booking = { id: 'b', date: TODAY, start: '16:30', end: '17:00', title: 'Ретро' };
const stored = (id: string) => bookingStore.read().find((booking) => booking.id === id);
const addOther = () => bookingStore.write([...bookingStore.read(), other]);
const change = (id: string, changes: Partial<Booking>) =>
  bookingStore.write(
    bookingStore.read().map((booking) => (booking.id === id ? { ...booking, ...changes } : booking)),
  );
const confirm = (name: string) => within(dialog()).getByRole('button', { name });

type User = Awaited<ReturnType<typeof open>>['user'];

async function startDeleting(user: User, range: string) {
  await user.click(button(`Удалить бронь ${range}`));
  await user.click(confirm('Удалить'));
}

describe('удаление, пока пользователь занят другим', () => {
  it('правимую бронь удалили при открытом диалоге: открывается выбранная, с названием', async () => {
    addOther();
    const release = holdResponses('delete');
    const { user } = await open();
    await user.click(button('Изменить брони 15:00–16:00'));
    await user.type(titleInput(), ' 2');
    await startDeleting(user, '15:00–16:00');
    await user.click(button('Изменить брони 16:30–17:00'));
    release();
    await screen.findByText('Бронь удалена: 15:00–16:00');

    await user.click(confirm('Отменить изменения'));
    expect(titleInput()).toHaveValue('Ретро');
    expect(startSelect()).toHaveValue('16:30');
    await user.click(button('Сохранить'));
    await screen.findByText(/Изменения сохранены/);
    expect(stored('b')).toEqual(other);
  });

  it('фокус не уводится из поля, в котором печатают', async () => {
    const release = holdResponses('delete');
    const { user } = await open();
    await startDeleting(user, '15:00–16:00');
    await user.type(titleInput(), 'Ре');
    release();
    await screen.findByText('Бронь удалена: 15:00–16:00');
    expect(titleInput()).toHaveFocus();
  });

  it('после ухода на другой день фокус на месте, а в сообщении есть дата', async () => {
    const release = holdResponses('delete');
    const { user } = await open();
    await startDeleting(user, '15:00–16:00');
    await user.click(button('Следующий день'));
    release();
    expect(
      await screen.findByText(/Бронь удалена: 15:00–16:00, вторник, 22 декабря/),
    ).toBeInTheDocument();
    expect(button('Следующий день')).toHaveFocus();
  });

  it('увиденный результат убирается при смене даты', async () => {
    const { user } = await open();
    await startDeleting(user, '15:00–16:00');
    await screen.findByText('Бронь удалена: 15:00–16:00');
    await user.click(button('Следующий день'));
    expect(screen.queryByText(/Бронь удалена/)).not.toBeInTheDocument();
  });

  it('результат, пришедший при открытом диалоге, виден после смены даты', async () => {
    addOther();
    const release = holdResponses('delete');
    const { user } = await open();
    await user.click(button('Изменить брони 16:30–17:00'));
    await user.type(titleInput(), ' 2');
    await startDeleting(user, '15:00–16:00');
    await user.click(button('Следующий день'));
    release();
    await screen.findByText('Бронь удалена: 15:00–16:00');
    await user.click(confirm('Отменить изменения'));
    expect(screen.getByText(/Бронь удалена: 15:00–16:00, вторник, 22 декабря/)).toBeInTheDocument();
  });

  it('форма удалённой брони закрылась под фокусом: фокус на заголовке формы', async () => {
    const release = holdResponses('delete');
    const { user } = await open();
    await user.click(button('Изменить брони 15:00–16:00'));
    await startDeleting(user, '15:00–16:00');
    await user.click(titleInput());
    release();
    await screen.findByText('Бронь удалена: 15:00–16:00');
    await waitFor(() => expect(heading('Новая бронь')).toBeInTheDocument());
    expect(heading('Новая бронь')).toHaveFocus();
  });

  it('пока идёт удаление, другое не начать', async () => {
    addOther();
    const release = holdResponses('delete');
    const { user } = await open();
    await startDeleting(user, '15:00–16:00');
    const second = button('Удалить бронь 16:30–17:00');
    expect(second).toHaveAttribute('aria-disabled', 'true');
    await user.click(second);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    release();
    await screen.findByText('Бронь удалена: 15:00–16:00');
    expect(sent('DELETE')).toHaveLength(1);
  });

  it('повторный запуск удаления во время первого отклоняется', async () => {
    addOther();
    const release = holdResponses('delete');
    const client = createQueryClient();
    const { result } = renderHook(() => useDeletion(false, TODAY, () => {}), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    act(() => {
      void result.current.run(upcoming);
      void result.current.run(other);
    });
    release();
    await waitFor(() => expect(result.current.notice).not.toBe(''));
    expect(sent('DELETE')).toHaveLength(1);
    expect(stored('b')).toBeDefined();
  });
});

describe('бронь изменили извне', () => {
  it('идущую удалили под фокусом на «Конец»: фокус на заголовке формы', async () => {
    const { user, client } = await open();
    await user.click(button('Изменить конец брони 12:00–13:00'));
    expect(endSelect()).toHaveFocus();
    removeFromStore('o');
    await act(() => client.invalidateQueries());
    await screen.findByText(/Прежнее время уже прошло/);
    expect(endSelect()).toBeDisabled();
    expect(heading('Изменение брони')).toHaveFocus();
  });

  it('сообщение об успехе называет сохранённое время, а не черновик', async () => {
    const { user } = await open();
    await user.click(button('Изменить брони 15:00–16:00'));
    await user.selectOptions(endSelect(), '16:30');
    change('u', { start: '15:15' });
    await user.click(button('Сохранить'));
    expect(await screen.findByText(/Изменения сохранены/)).toHaveTextContent(
      'Изменения сохранены: 15:15–16:30',
    );
  });
});

describe('правка отправляет только изменённое', () => {
  function captureChanges() {
    const bodies: unknown[] = [];
    server.use(
      http.patch('*/api/bookings/:id', async ({ request }) => {
        bodies.push(await request.clone().json());
      }),
    );
    return bodies;
  }

  it('чужое изменение названия не затирается', async () => {
    const bodies = captureChanges();
    const { user } = await open();
    await user.click(button('Изменить брони 15:00–16:00'));
    await user.selectOptions(endSelect(), '16:30');
    change('u', { title: 'Переименовано' });
    await user.click(button('Сохранить'));
    await screen.findByText(/Изменения сохранены/);
    expect(bodies).toEqual([{ end: '16:30' }]);
    expect(stored('u')).toMatchObject({ end: '16:30', title: 'Переименовано' });
  });

  it('нетронутые поля показывают свежие значения и не считаются правкой', async () => {
    const { user, client } = await open();
    await user.click(button('Изменить брони 15:00–16:00'));
    change('u', { title: 'Переименовано', end: '16:15' });
    await act(() => client.invalidateQueries());
    await waitFor(() => expect(titleInput()).toHaveValue('Переименовано'));
    expect(endSelect()).toHaveValue('16:15');
    await user.click(button('Следующий день'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('изменённое поле не заменяется свежим', async () => {
    const { user, client } = await open();
    await user.click(button('Изменить брони 15:00–16:00'));
    await user.clear(titleInput());
    change('u', { title: 'Переименовано', start: '15:15' });
    await act(() => client.invalidateQueries());
    await waitFor(() => expect(startSelect()).toHaveValue('15:15'));
    expect(titleInput()).toHaveValue('');
    await user.click(button('Сохранить'));
    await screen.findByText(/Изменения сохранены/);
    expect(stored('u')).not.toHaveProperty('title');
    expect(stored('u')).toMatchObject({ start: '15:15' });
  });
});
