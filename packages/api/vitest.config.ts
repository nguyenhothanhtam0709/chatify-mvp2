import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Resolves the path aliases declared in tsconfig.json.
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    maxWorkers: 2,
    root: './',
    include: ['{src,test}/**/*.{spec,test}.{ts,tsx}'],
    // Spies and mocks start fresh in every test, so no test depends on another's setup.
    clearMocks: true,
    restoreMocks: true,
    // Without include, files no test imports are missing from the report
    // instead of showing 0%.
    coverage: {
      include: ['src/**/*.ts'],
      // main.ts and modules are wiring, exercised by the e2e suite instead.
      exclude: ['src/**/*.{spec,test}.ts', 'src/main.ts', 'src/**/*.module.ts'],
      // Enforced only when coverage runs: the root test script runs test:cov.
      // Branches sit lower because emitDecoratorMetadata adds a never-taken
      // `typeof X === 'undefined'` branch to every class with injected params.
      thresholds: { lines: 80, functions: 80, statements: 80, branches: 50 },
    },
  },
});
