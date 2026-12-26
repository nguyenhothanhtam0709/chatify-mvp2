import { defineConfig } from 'vitest/config';
import type { Reporter } from 'vitest/node';

// Lint catches .skip and .todo but not skipIf, runIf or ctx.skip(), so a test
// that never ran fails the run instead of passing as green. A -t filter skips
// the rest on purpose, so the check stands down then.
export function failOnSkippedTests(): Reporter {
  let filtered = false;
  return {
    onInit(vitest): void {
      filtered = vitest.config.testNamePattern !== undefined;
    },
    onTestRunEnd(testModules): void {
      const skipped = testModules.flatMap((testModule) => [
        ...testModule.children.allTests('skipped'),
      ]);
      if (!filtered && skipped.length > 0) {
        const names = skipped.map((test) => test.fullName).join(', ');
        throw new Error(`${skipped.length} test(s) did not run: ${names}`);
      }
    },
  };
}

export default defineConfig({
  // Resolves the path aliases declared in tsconfig.json.
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    maxWorkers: 2,
    root: './',
    include: ['src/**/*.spec.ts'],
    reporters: ['default', failOnSkippedTests()],
    // Spies and mocks start fresh in every test, so no test depends on another's setup.
    clearMocks: true,
    restoreMocks: true,
    // Without include, files no test imports are missing from the report
    // instead of showing 0%.
    coverage: {
      include: ['src/**/*.ts'],
      // main.ts and modules are wiring, exercised by the e2e suite instead.
      exclude: ['src/**/*.spec.ts', 'src/main.ts', 'src/**/*.module.ts'],
      // Enforced only when coverage runs: the root test script runs test:cov.
      // 80% across the package, plus a lower floor on every file so a
      // well-tested module cannot carry an untested new one, without one
      // missed branch in a small file failing the run. Vitest counts the glob's
      // files into the package totals too.
      // Branches sit lower because emitDecoratorMetadata adds a never-taken
      // `typeof X === 'undefined'` branch to every class with injected params.
      thresholds: {
        lines: 80,
        functions: 80,
        statements: 80,
        branches: 50,
        'src/**': { perFile: true, lines: 60, functions: 60, statements: 60, branches: 40 },
      },
    },
  },
});
