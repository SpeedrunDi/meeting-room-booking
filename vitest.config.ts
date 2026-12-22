import { defineConfig } from 'vitest/config';

// TZ задаётся в главном процессе до старта воркеров: так Date в тестах
// работает по Бишкеку на любой машине и в любом pool.
process.env.TZ = 'Asia/Bishkek';

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
