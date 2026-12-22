import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { createQueryClient } from './api/query-client';
import { StartupError } from './startup-error';
import { App } from './ui/app';
import './ui/theme.css';

const container = document.getElementById('root');
if (!container) {
  throw new Error('Не найден элемент #root');
}
const root = createRoot(container);
const render = (node: ReactNode) => root.render(<StrictMode>{node}</StrictMode>);

async function bootstrap() {
  let demoPanel: ReactNode;
  // Условие подставляется при сборке: при выключенном mock его код не попадает в бандл.
  if (import.meta.env.VITE_ENABLE_MOCKS === 'true') {
    const [{ startMocks }, { DemoPanel }] = await Promise.all([
      import('./mocks/browser'),
      import('./mocks/demo-panel'),
    ]);
    await startMocks();
    demoPanel = <DemoPanel />;
  }
  render(
    <QueryClientProvider client={createQueryClient()}>
      <App demoPanel={demoPanel} />
    </QueryClientProvider>,
  );
}

bootstrap().catch((error: unknown) => {
  console.error(error);
  render(<StartupError />);
});
