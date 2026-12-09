import { defineConfig } from 'vitest/config';

// Serverové testy proti skutečnému PostgreSQL – spouštěj přes ../scripts/test-server.sh
export default defineConfig({
  test: {
    include: ['tests/server/**/*.test.ts'],
    environment: 'node',
    fileParallelism: false,
    testTimeout: 20000,
  },
});
