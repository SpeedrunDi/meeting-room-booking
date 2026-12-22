import { setupWorker } from 'msw/browser';
import { createHandlers } from './handlers';

export async function startMocks(): Promise<void> {
  const worker = setupWorker(...createHandlers({ delayMs: 400 }));
  await worker.start({
    onUnhandledFrame: 'bypass',
    serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` },
  });
}
