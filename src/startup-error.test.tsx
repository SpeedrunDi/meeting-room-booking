// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { StartupError } from './startup-error';

afterEach(cleanup);

it('сбой запуска mock: понятное сообщение вместо пустой страницы', () => {
  render(<StartupError />);
  const alert = screen.getByRole('alert');
  expect(alert).toHaveTextContent('Не удалось запустить демо-сервер');
  expect(alert).toHaveTextContent('перезагрузите страницу');
});
