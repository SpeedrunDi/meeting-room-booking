// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { bookingStore } from '../../mocks/storage';
import { open, setupAppEnvironment } from './helpers';

setupAppEnvironment();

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
