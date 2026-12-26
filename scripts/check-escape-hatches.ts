// Fails when code slips past the gates without touching the shared configs:
// - code other than runnable tests silencing the linter or the type checker
//   inline (oxlint has no flag to ignore inline directives),
// - tool configs or ignore files outside an allowlist of paths (a nested file
//   could override the shared rules or hide files from a tool, and a denylist
//   always misses a variant),
// - test files that no vitest config would ever run,
// - code outside the folders that lint and typecheck cover (src/ could import
//   it, and vite would bundle it unchecked),
// - JavaScript anywhere (no allowJs, so tsc never checks it and a .d.ts beside
//   it can claim any type while vite still bundles it),
// - declaration files outside an allowlist (a .d.ts can redeclare any global,
//   e.g. process or document, bypassing each tsconfig's explicit lib/types).
// Helpers under test/ get no exemption here or in .oxlintrc.json, so production
// code gains nothing by importing them.
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

// .scratch and .agents are scanned: they hold markdown only, and code placed
// there is neither linted nor type-checked. .claude is skipped because it holds
// git worktrees, full copies of the repo that would report every file twice.
const IGNORED_DIRS = new Set(['node_modules', '.git', 'dist', 'coverage', '.claude']);

const ESCAPE_HATCH = /(eslint|oxlint)-(disable|enable)|@ts-(ignore|expect-error|nocheck)/u;

// Any file a lint, format, type-check or test tool might pick up as config,
// or that could hide files from one (.gitignore, .eslintignore, .prettierignore...).
const TOOL_CONFIG = [
  /^\.[\w-]*ignore$/u,
  /^\.?(oxlint|oxfmt)/u,
  /^(vite|vitest)\.(config|workspace|projects)\b/u,
  /^tsconfig.*\.json$/u,
  /^\.editorconfig$/u,
  /^(\.prettierrc|prettier\.config)/u,
];
const ALLOWED_CONFIGS = new Set([
  '.gitignore',
  'packages/api/.gitignore',
  'packages/web/.gitignore',
  '.oxlintrc.json',
  'oxfmt.config.ts',
  'tsconfig.base.json',
  'scripts/tsconfig.json',
  'packages/api/.oxlintrc.json',
  'packages/api/oxfmt.config.ts',
  'packages/api/tsconfig.json',
  'packages/api/tsconfig.app.json',
  'packages/api/tsconfig.test.json',
  'packages/api/tsconfig.build.json',
  'packages/api/tsconfig.build.prod.json',
  'packages/api/vitest.config.ts',
  'packages/api/vitest.config.e2e.ts',
  'packages/web/.oxlintrc.json',
  'packages/web/oxfmt.config.ts',
  'packages/web/tsconfig.json',
  'packages/web/tsconfig.app.json',
  'packages/web/tsconfig.test.json',
  'packages/web/tsconfig.node.json',
  'packages/web/vite.config.ts',
]);

const ANY_CODE = /\.[cm]?tsx?$/u;
const JS_FILE = /\.[cm]?jsx?$/u;
const DECLARATION = /\.d\.[cm]?ts$/u;
const ALLOWED_DECLARATIONS = new Set<string>([]);
// Where code may live; tool configs anywhere are covered by ALLOWED_CONFIGS.
const CODE_HOME = /^(packages\/[^/]+\/(src|test)|scripts)\//u;
// The test token must end the name, so helpers like test-utils.ts are not tests.
const LOOKS_LIKE_TEST = /(^|[._-])(spec|test)s?\.[cm]?tsx?$/iu;
// Must stay in sync with the `include` of each vitest config.
const RUNNABLE_TESTS = [
  /^packages\/(api|web)\/(src|test)\/.+\.(spec|test)\.tsx?$/u,
  /^packages\/api\/test\/.+\.e2e-spec\.ts$/u,
];

type Violation = { file: string; line?: number; message: string };

function listFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (IGNORED_DIRS.has(entry.name)) {
      return [];
    }
    const path = dir === '.' ? entry.name : join(dir, entry.name);
    return entry.isDirectory() ? listFiles(path) : [path];
  });
}

// Only files a vitest config actually runs; helpers under test/ get no exemption.
function isRunnableTest(file: string): boolean {
  return RUNNABLE_TESTS.some((pattern) => pattern.test(file));
}

function findLines(file: string, pattern: RegExp, message: string): Violation[] {
  return readFileSync(file, 'utf8')
    .split('\n')
    .flatMap((text, index) =>
      pattern.test(text) ? [{ file, line: index + 1, message: `${message}: ${text.trim()}` }] : [],
    );
}

const files = listFiles('.');
const codeFiles = files.filter((file) => ANY_CODE.test(file));

const escapeHatches = codeFiles
  .filter((file) => !isRunnableTest(file))
  .flatMap((file) => findLines(file, ESCAPE_HATCH, 'escape hatch not allowed outside tests'));

const strayConfigs = files
  .filter((file) => TOOL_CONFIG.some((pattern) => pattern.test(basename(file))))
  .filter((file) => !ALLOWED_CONFIGS.has(file))
  .map((file) => ({
    file,
    message: 'tool config or ignore file not in the allowlist of scripts/check-escape-hatches.ts',
  }));

const unrunnableTests = codeFiles
  .filter((file) => LOOKS_LIKE_TEST.test(basename(file)))
  .filter((file) => !isRunnableTest(file))
  .map((file) => ({
    file,
    message:
      'no vitest config runs this file: use *.{spec,test}.ts(x) under src/ or test/, or *.e2e-spec.ts under packages/api/test/',
  }));

const strayCode = codeFiles
  .filter((file) => !CODE_HOME.test(file) && !ALLOWED_CONFIGS.has(file))
  .map((file) => ({
    file,
    message:
      'code outside packages/*/{src,test}/ or scripts/ is never linted: move it, or allowlist it as a tool config',
  }));

const jsFiles = files
  .filter((file) => JS_FILE.test(file))
  .map((file) => ({
    file,
    message:
      'JavaScript is not allowed (no allowJs: tsc never checks it): write TypeScript instead',
  }));

const strayDeclarations = files
  .filter((file) => DECLARATION.test(file))
  .filter((file) => !ALLOWED_DECLARATIONS.has(file))
  .map((file) => ({
    file,
    message:
      'declaration file not in the allowlist of scripts/check-escape-hatches.ts: it can redeclare globals',
  }));

const violations: Violation[] = [
  ...escapeHatches,
  ...strayConfigs,
  ...unrunnableTests,
  ...strayCode,
  ...jsFiles,
  ...strayDeclarations,
];

for (const { file, line, message } of violations) {
  console.error(`${line === undefined ? file : `${file}:${line}`}: ${message}`);
}
process.exitCode = violations.length > 0 ? 1 : 0;
