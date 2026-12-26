import { defineConfig } from 'oxfmt';

export default defineConfig({
  singleQuote: true,
  semi: true,
  trailingComma: 'all',
  printWidth: 100,
  sortImports: {},
  sortPackageJson: true,
  ignorePatterns: [
    '**/dist/**',
    '**/coverage/**',
    'pnpm-lock.yaml',
    '.claude/**',
    '.scratch/**',
    '.agents/**',
  ],
});
