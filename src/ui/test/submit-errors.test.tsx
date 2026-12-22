// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { setDemoState } from '../../mocks/demo-state';
import { createHandlers } from '../../mocks/handlers';
import {
  button,
  dialog,
  endSelect,
  heading,
  open,
  sent,
  server,
  startSelect,
  titleInput,
  setupAppEnvironment,
} from './helpers';

setupAppEnvironment();

async function fillNew() {
  const context = await open();
  await context.user.selectOptions(startSelect(), '16:00');
  await context.user.type(titleInput(), 'Ретро');
  return context;
}

function expectInputKept(end = '16:30') {
  expect(startSelect()).toHaveValue('16:00');
  expect(endSelect()).toHaveValue(end);
  expect(titleInput()).toHaveValue('Ретро');
}

describe('409', () => {
  it('сообщение с занятым временем, ввод цел, выбранное помечено, список обновлён', async () => {
    const { user } = await fillNew();
    setDemoState({ simulateConflict: true });
    await user.click(button('Забронировать'));
    const message = await screen.findByText(
      'Время занято: 16:00–16:30 «Чужая бронь». Список обновлён, выберите другое время',
    );
    await waitFor(() => expect(message).toHaveFocus());
    expectInputKept();
    expect(screen.getByRole('option', { name: '16:00 — занято' })).toBeDisabled();
    expect(within(screen.getByRole('list')).getByText('Чужая бронь')).toBeInTheDocument();
  });

  it('при правке', async () => {
    const { user } = await open();
    await user.click(button('Изменить брони 15:00–16:00'));
    await user.selectOptions(endSelect(), '16:30');
    setDemoState({ simulateConflict: true });
    await user.click(button('Сохранить'));
    expect(await screen.findByText(/Время занято: 16:00–16:30/)).toBeInTheDocument();
    expect(endSelect()).toHaveValue('16:30');
    expect(screen.getByRole('option', { name: '16:30 — занято' })).toBeDisabled();
    expect(heading('Изменение брони')).toBeInTheDocument();
  });

  it('клиентская проверка показывает те же пересечения', async () => {
    const { user, client } = await fillNew();
    server.use(
      http.get('*/api/bookings', () =>
        HttpResponse.json([{ id: 'x', date: '2026-12-22', start: '16:00', end: '17:00' }]),
      ),
    );
    await client.invalidateQueries();
    await screen.findByRole('option', { name: '16:00 — занято' });
    await user.click(button('Забронировать'));
    expect(
      await screen.findByText('Время занято: 16:00–17:00. Выберите другое время'),
    ).toBeInTheDocument();
    expect(sent('POST')).toHaveLength(0);
  });
});

describe('422', () => {
  const reject = (body: object) =>
    server.use(
      http.post('*/api/bookings', () =>
        HttpResponse.json({ code: 'VALIDATION_FAILED', ...body }, { status: 422 }),
      ),
    );

  it('ошибка у поля получает фокус, общая — над формой', async () => {
    const { user } = await fillNew();
    reject({
      message: 'm',
      fieldErrors: { title: 'Слишком длинное название' },
      formError: 'Проверьте бронь',
    });
    await user.click(button('Забронировать'));
    await waitFor(() => expect(titleInput()).toHaveFocus());
    expect(titleInput()).toBeInvalid();
    expect(titleInput()).toHaveAccessibleDescription('Слишком длинное название');
    expect(screen.getByRole('alert')).toHaveTextContent('Проверьте бронь');
    expectInputKept();
  });

  it('без полей и общей ошибки показывается message', async () => {
    const { user } = await fillNew();
    reject({ message: 'Сервер отклонил бронь' });
    await user.click(button('Забронировать'));
    await waitFor(() => expect(screen.getByText('Сервер отклонил бронь')).toHaveFocus());
  });
});

describe('сеть и 500', () => {
  it('обрыв сети при создании: один POST и предупреждение', async () => {
    const { user } = await fillNew();
    server.use(http.post('*/api/bookings', () => HttpResponse.error()));
    await user.click(button('Забронировать'));
    expect(await screen.findByText(/Бронь могла сохраниться/)).toBeInTheDocument();
    expect(sent('POST')).toHaveLength(1);
    expectInputKept();
  });

  it('500 при отправке', async () => {
    const { user } = await fillNew();
    server.use(http.post('*/api/bookings', () => new HttpResponse(null, { status: 500 })));
    await user.click(button('Забронировать'));
    await waitFor(() =>
      expect(screen.getByText('Ошибка сервера. Попробуйте ещё раз')).toHaveFocus(),
    );
    expectInputKept();
  });

  it('500 при удалении: сообщение у брони, бронь остаётся', async () => {
    const { user } = await open();
    setDemoState({ simulateServerError: true });
    await user.click(button('Удалить бронь 15:00–16:00'));
    await user.click(within(dialog()).getByRole('button', { name: 'Удалить' }));
    expect(
      await screen.findByText(/Не удалось удалить бронь 15:00–16:00\. Ошибка сервера/),
    ).toBeInTheDocument();
    expect(button('Удалить бронь 15:00–16:00')).toHaveAttribute('aria-disabled', 'false');
  });

  it('бронь создана, но список не обновился: это не ошибка сохранения', async () => {
    const { user } = await fillNew();
    server.use(http.get('*/api/bookings', () => new HttpResponse(null, { status: 500 })));
    await user.click(button('Забронировать'));
    expect(await screen.findByText('Бронь создана: 16:00–16:30')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Не удалось обновить список');
    expect(titleInput()).toHaveValue('');
    expect(heading('Новая бронь')).toHaveFocus();
  });
});

describe('во время отправки', () => {
  it('нельзя уйти из сеанса, кнопки не теряют фокус', async () => {
    server.use(...createHandlers({ delayMs: 80 }));
    const { user } = await open();
    await user.click(button('Изменить брони 15:00–16:00'));
    await user.click(button('Сохранить'));
    expect(button('Сохраняем…')).toHaveFocus();
    await user.click(button('Отменить правку'));
    await user.click(button('Следующий день'));
    await user.click(button('Изменить конец брони 12:00–13:00'));
    await user.click(button('Удалить бронь 15:00–16:00'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Дата')).toHaveValue('2026-12-22');
    expect(heading('Изменение брони')).toBeInTheDocument();
    expect(await screen.findByText('Изменения сохранены: 15:00–16:00')).toBeInTheDocument();
  });
});
