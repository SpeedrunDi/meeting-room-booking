// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from '../confirm-dialog';
import { button, dialog, open, server, setupAppEnvironment, titleInput } from './helpers';

setupAppEnvironment();
afterEach(cleanup);

const DELETE_BUTTON = 'Удалить бронь 15:00–16:00';
const inDialog = (name: string) => within(dialog()).getByRole('button', { name });

describe('фокус после диалога', () => {
  it('отмена удаления возвращает фокус на кнопку брони', async () => {
    const { user } = await open();
    await user.click(button(DELETE_BUTTON));
    await user.click(inDialog('Оставить'));
    expect(button(DELETE_BUTTON)).toHaveFocus();
  });

  it('неудачное удаление возвращает фокус на кнопку брони', async () => {
    server.use(http.delete('*/api/bookings/:id', () => new HttpResponse(null, { status: 500 })));
    const { user } = await open();
    await user.click(button(DELETE_BUTTON));
    await user.click(inDialog('Удалить'));
    await screen.findByText(/Не удалось удалить бронь/);
    expect(button(DELETE_BUTTON)).toHaveFocus();
  });

  it('«Продолжить правку» возвращает фокус туда, где он был', async () => {
    const { user } = await open();
    await user.click(button('Изменить брони 15:00–16:00'));
    await user.type(titleInput(), ' 2');
    await user.click(button('Следующий день'));
    await user.click(inDialog('Продолжить правку'));
    expect(button('Следующий день')).toHaveFocus();
  });
});

describe('вызовы обработчиков', () => {
  function show() {
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    // StrictMode: повторный запуск эффекта не должен сам закрывать диалог.
    render(
      <StrictMode>
        <ConfirmDialog
          title="Удалить?"
          text="Бронь"
          confirmLabel="Да"
          cancelLabel="Нет"
          onClose={onClose}
          onConfirm={onConfirm}
        />
      </StrictMode>,
    );
    return { onClose, onConfirm, user: userEvent.setup() };
  }

  it.each([
    ['Да', 1],
    ['Нет', 0],
  ])('кнопка «%s»', async (name, confirmed) => {
    const { onClose, onConfirm, user } = show();
    await act(() => Promise.resolve());
    expect(onClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledTimes(confirmed);
  });

  it('Esc закрывает без подтверждения', async () => {
    const { onClose, onConfirm } = show();
    await act(() => Promise.resolve());
    // По Esc браузер сам вызывает close() у открытого диалога.
    await act(async () => {
      (dialog() as HTMLDialogElement).close();
      await Promise.resolve();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
