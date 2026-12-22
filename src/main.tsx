import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { createQueryClient } from './api/query-client';
import { App } from './app';
import { StartupError } from './startup-error';

const container = document.getElementById('root');
if (!container) {
  throw new Error('Не найден элемент #root');
}
const root = createRoot(container);
const render = (node: ReactNode) => root.render(<StrictMode>{node}</StrictMode>);

async function bootstrap() {
  // Условие подставляется при сборке: при выключенном mock его код не попадает в бандл.
  if (import.meta.env.VITE_ENABLE_MOCKS === 'true') {
    const { startMocks } = await import('./mocks/browser');
    await startMocks();
  }
  render(
    <QueryClientProvider client={createQueryClient()}>
      <App />
    </QueryClientProvider>,
  );
}

bootstrap().catch((error: unknown) => {
  console.error(error);
  render(<StartupError />);
});
