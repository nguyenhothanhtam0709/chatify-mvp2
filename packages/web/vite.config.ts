import babel from '@rolldown/plugin-babel';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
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

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [react(), babel({ presets: [reactCompilerPreset()] })],
  test: {
    environment: 'jsdom',
    globals: true,
    maxWorkers: 2,
    clearMocks: true,
    restoreMocks: true,
    setupFiles: ['./test/setup.ts'],
    include: ['src/**/*.spec.{ts,tsx}'],
    reporters: ['default', failOnSkippedTests()],
    // Without include, files no test imports are missing from the report
    // instead of showing 0%.
    coverage: {
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.spec.{ts,tsx}'],
      // Package total plus per-file floor, as in the api. No decorator metadata
      // here, so branches need not sit lower as they do there.
      thresholds: {
        lines: 80,
        functions: 80,
        statements: 80,
        branches: 80,
        'src/**': { perFile: true, lines: 60, functions: 60, statements: 60, branches: 60 },
      },
    },
  },
});
