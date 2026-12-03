import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    testTimeout: 15000,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://test:test@localhost:5432/ecommerce_test?schema=public',
      JWT_ACCESS_SECRET: 'e2e-test-access-secret-key-min-32-chars-long',
      JWT_ACCESS_EXPIRES_IN: '15m',
      JWT_REFRESH_SECRET: 'e2e-test-refresh-secret-key-min-32-chars-long',
      JWT_REFRESH_EXPIRES_IN: '7d',
    },
  },
});
