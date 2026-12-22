import { QueryClient } from '@tanstack/react-query';

export function createQueryClient(): QueryClient {
  // Ошибки показываются сразу, а POST не уходит сам после восстановления сети.
  const options = { retry: false, networkMode: 'always' } as const;
  return new QueryClient({ defaultOptions: { queries: options, mutations: options } });
}
