import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Never the dev database: the tests empty the tables
    env: {
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ??
        'postgresql://shopstock:shopstock@localhost:5432/shopstock_test?schema=public',
    },
    fileParallelism: false,
  },
});
