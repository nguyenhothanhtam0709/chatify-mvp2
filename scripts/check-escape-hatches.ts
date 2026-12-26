// Fails when code slips past the gates without touching the shared configs:
// - code silencing the linter or the type checker inline (oxlint has no flag
//   to ignore inline directives), except a next-line oxlint disable that names
//   its rules and gives a reason. Tests get no exemption: a file-level lint
//   disable plus a no-check comment would let a test skip type checking,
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
// - test-only files reaching production through a resolved TypeScript import.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';

// .scratch and .agents are scanned: they hold markdown only, and code placed
// there is neither linted nor type-checked. .claude/worktrees is skipped because
// it holds git worktrees, full copies of the repo that would report every file
// twice. Skipped by full path, never by name: src/dist/ is still scanned.
const IGNORED_DIRS = new Set([
  '.git',
  'node_modules',
  '.claude/worktrees',
  ...['api', 'web'].flatMap((name) =>
    ['node_modules', 'dist', 'coverage'].map((dir) => `packages/${name}/${dir}`),
  ),
]);

const ESCAPE_HATCH = /(eslint|oxlint)-(disable|enable)|@ts-(ignore|expect-error|nocheck)/u;
// The one escape hatch allowed: a whole-line comment silencing named rules on
// the next line only, with a reason. Block and file disables stay banned, as
// do @ts-* comments: the type checker is never silenced. Tests that need
// invalid input use a type assertion, which their lint override allows.
// --report-unused-disable-directives fails a disable once it goes stale.
const JUSTIFIED_DISABLE =
  /^(?:\/\/|\/\*|\{\/\*)\s*oxlint-(?:disable)-next-line\s+(?<rules>[\w@/-]+(?:\s*,\s*[\w@/-]+)*)\s+--\s+(?<reason>\S.{8,}\S)\s*(?:\*\/\}?)?$/u;
// Split so this file does not match ESCAPE_HATCH itself.
const DISABLE_SYNTAX = ['// oxlint', 'disable-next-line <rule> -- <reason>'].join('-');
// Boundaries no reason can waive: config access, test tooling in production
// and any. Matched on the bare rule name, so plugin prefixes do not slip past.
const NON_DISABLABLE = new Set([
  'no-restricted-imports',
  'no-restricted-globals',
  'no-restricted-properties',
  'no-process-env',
  'no-explicit-any',
]);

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
const CODE_HOME =
  /^(?:packages\/api\/(?:src|test)\/.+\.ts|packages\/web\/(?:src|test)\/.+\.tsx?|scripts\/.+\.ts)$/u;
// The test token must end the name, so helpers like test-utils.ts are not tests.
const LOOKS_LIKE_TEST = /(^|[._-])(spec|test)s?\.[cm]?tsx?$/iu;
// Must stay in sync with the `include` of each vitest config.
const RUNNABLE_TESTS = [
  /^packages\/api\/src\/.+\.spec\.ts$/u,
  /^packages\/web\/src\/.+\.spec\.tsx?$/u,
  /^packages\/api\/test\/.+\.e2e-spec\.ts$/u,
];
const TEST_DIRECTORY = /^packages\/(api|web)\/test\//u;
// The config that compiles each package's production code.
const PRODUCTION_CONFIGS = ['packages/api/tsconfig.build.json', 'packages/web/tsconfig.app.json'];

type Violation = { file: string; line?: number; message: string };
type Disable = { file: string; line: number; rules: string[]; reason: string };

function listFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = dir === '.' ? entry.name : join(dir, entry.name);
    if (IGNORED_DIRS.has(path)) {
      return [];
    }
    return entry.isDirectory() ? listFiles(path) : [path];
  });
}

// Only files a vitest config actually runs; helpers under test/ get no exemption.
function isRunnableTest(file: string): boolean {
  return RUNNABLE_TESTS.some((pattern) => pattern.test(file));
}

// TypeScript's resolved file list also catches re-exports, literal dynamic
// imports and path aliases, even when a test is excluded from the production config.
function findProductionTestImports(config: string): Violation[] {
  const output = execFileSync(
    process.execPath,
    ['node_modules/typescript/bin/tsc', '-p', config, '--listFilesOnly'],
    { encoding: 'utf8' },
  );

  return output
    .split('\n')
    .map((file) => relative('.', file.trim()))
    .filter((file) => TEST_DIRECTORY.test(file) || isRunnableTest(file))
    .map((file) => ({
      file,
      message: `test-only file included in production compilation (${config}): run \`tsc -p ${config} --explainFiles\` to find the importer`,
    }));
}

const files = listFiles('.');
const codeFiles = files.filter((file) => ANY_CODE.test(file));

function parseDisable(file: string, line: number, text: string): Disable | undefined {
  const { rules, reason } = JUSTIFIED_DISABLE.exec(text.trim())?.groups ?? {};
  if (rules === undefined || reason === undefined) {
    return undefined;
  }
  return { file, line, rules: rules.split(/\s*,\s*/u), reason };
}

function checkEscapeHatches(file: string): { disables: Disable[]; violations: Violation[] } {
  const disables: Disable[] = [];
  const violations: Violation[] = [];
  readFileSync(file, 'utf8')
    .split('\n')
    .forEach((text, index) => {
      if (!ESCAPE_HATCH.test(text)) {
        return;
      }
      const line = index + 1;
      const disable = parseDisable(file, line, text);
      const locked = disable?.rules.filter((rule) =>
        NON_DISABLABLE.has(rule.split('/').at(-1) ?? rule),
      );
      if (disable === undefined) {
        violations.push({
          file,
          line,
          message: `escape hatch must be \`${DISABLE_SYNTAX}\`: ${text.trim()}`,
        });
      } else if (locked !== undefined && locked.length > 0) {
        violations.push({ file, line, message: `rule cannot be disabled: ${locked.join(', ')}` });
      } else {
        disables.push(disable);
      }
    });
  return { disables, violations };
}

const escapeHatchResults = codeFiles.map((file) => checkEscapeHatches(file));
const escapeHatches = escapeHatchResults.flatMap(({ violations }) => violations);
const justifiedDisables = escapeHatchResults.flatMap(({ disables }) => disables);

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
      'no vitest config runs this file: use *.spec.ts(x) beside the code in src/, or *.e2e-spec.ts under packages/api/test/',
  }));

const strayCode = codeFiles
  .filter((file) => !CODE_HOME.test(file) && !ALLOWED_CONFIGS.has(file))
  .map((file) => ({
    file,
    message:
      'code is outside the supported TypeScript paths: use .ts in api/src, api/test or scripts, or .ts(x) in web/src or web/test',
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
  ...PRODUCTION_CONFIGS.flatMap((config) => findProductionTestImports(config)),
];

// Listed on every run so each disable stays in view for review.
for (const { file, line, rules, reason } of justifiedDisables) {
  console.error(`${file}:${line}: disables ${rules.join(', ')} -- ${reason}`);
}
for (const { file, line, message } of violations) {
  console.error(`${line === undefined ? file : `${file}:${line}`}: ${message}`);
}
process.exitCode = violations.length > 0 ? 1 : 0;
