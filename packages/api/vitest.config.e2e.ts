import { defineConfig } from 'vitest/config';

import { failOnSkippedTests } from './vitest.config.ts';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    maxWorkers: 2,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    reporters: ['default', failOnSkippedTests()],
    clearMocks: true,
    restoreMocks: true,
  },
});
