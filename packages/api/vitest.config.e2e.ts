import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    maxWorkers: 2,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    clearMocks: true,
    restoreMocks: true,
  },
});
