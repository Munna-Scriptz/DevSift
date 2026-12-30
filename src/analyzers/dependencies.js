import path from 'node:path';
import { open } from 'node:fs/promises';
import { builtinModules } from 'node:module';
import { readPackageJson } from './project.js';
import { analyzeStructure } from './structure.js';

const MAX_SCAN_BYTES = 512 * 1024;

const SOURCE_EXTENSIONS = new Set([
  '.js',
  '.mjs',
  '.cjs',
  '.jsx',
  '.ts',
  '.mts',
  '.cts',
  '.tsx',
  '.vue',
  '.svelte',
  '.astro',
  '.html',
  '.htm',
]);

const STYLE_EXTENSIONS = new Set(['.css', '.scss', '.sass', '.less']);

const CONFIG_FILE_PATTERNS = [
  /^(vite|next|nuxt|astro|svelte|webpack|rollup|esbuild|jest|vitest|playwright|babel|postcss|tailwind|turbo|eslint|prettier|angular|remix|storybook)\.config\.(js|mjs|cjs|ts|mts|cts|json|ya?ml)$/i,
  /^\.(eslintrc|prettierrc|babelrc|swcrc|stylelintrc)(\.(js|mjs|cjs|json|ya?ml))?$/i,
  /^eslint\.config\.(js|mjs|cjs|ts)$/i,
  /^tsconfig(\..+)?\.json$/i,
  /^jsconfig(\..+)?\.json$/i,
  /^tailwind\.config\.(js|mjs|cjs|ts)$/i,
  /^nodemon\.json$/i,
  /^\.storybook\/.+\.(js|mjs|ts|json)$/i,
];

const EXCLUDED_SCAN_FILES = new Set([
  'package.json',
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'bun.lock',
  'bun.lockb',
  'npm-shrinkwrap.json',
]);

const BUILTINS = new Set([...builtinModules, ...builtinModules.map((name) => `node:${name}`)]);

const IMPORT_FROM_RE = /\b(?:import|export)\s+[^;'"`]{0,400}?\bfrom\s*['"]([^'"]+)['"]/g;
const SIDE_EFFECT_IMPORT_RE = /\bimport\s*['"]([^'"]+)['"]/g;
const CALL_REFERENCE_RE = /\b(?:require|import)\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
const REQUIRE_RESOLVE_RE = /\brequire\.resolve\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
const QUOTED_STRING_RE = /['"]([^'"\r\n]{1,160})['"]/g;
const CSS_IMPORT_RE = /@(?:import|use)\s+['"]([^'"]+)['"]/g;

/**
 * Converts an import specifier to a package name, or null for built-ins,
 * relative paths, aliases and other non-package specifiers.
 */
export function normalizeSpecifier(specifier) {
  const spec = String(specifier || '').trim();
  if (!spec) return null;
  if (
    spec.startsWith('.') ||
    spec.startsWith('/') ||
    spec.startsWith('\\') ||
    spec.startsWith('#') ||
    spec.includes('://') ||
    spec.startsWith('file:') ||
    spec.startsWith('data:')
  ) {
    return null;
  }
  if (BUILTINS.has(spec) || spec.startsWith('node:')) return null;

  const root = spec.startsWith('@')
    ? spec.split('/').slice(0, 2).join('/')
    : spec.split('/')[0];

  if (!/^(?:@[a-z0-9~][a-z0-9._~-]*\/)?[a-z0-9~][a-z0-9._~-]*$/i.test(root)) {
    return null;
  }
  return root;
}

/**
 * Extracts raw import/require/dynamic-import specifiers from source text.
 */
export function extractSpecifiers(content) {
  const specifiers = [];
  const patterns = [
    IMPORT_FROM_RE,
    SIDE_EFFECT_IMPORT_RE,
    CALL_REFERENCE_RE,
    REQUIRE_RESOLVE_RE,
  ];

  for (const pattern of patterns) {
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(content)) !== null) {
      specifiers.push(match[1]);
    }
  }
  return specifiers;
}

function isConfigFile(file) {
  const rel = file.relativePath || file.name;
  if (CONFIG_FILE_PATTERNS.some((pattern) => pattern.test(rel))) return true;
  const dir = path.posix.dirname(rel);
  return dir === '.' && /^[^.].*\.(json|ya?ml)$/i.test(file.name);
}

function isScannable(file) {
  if (EXCLUDED_SCAN_FILES.has(file.name.toLowerCase())) return false;
  const ext = file.extension.toLowerCase();
  if (SOURCE_EXTENSIONS.has(ext) || STYLE_EXTENSIONS.has(ext)) return true;
  return isConfigFile(file);
}

async function readCapped(filePath, limit = MAX_SCAN_BYTES) {
  let handle;
  try {
    handle = await open(filePath, 'r');
    const stats = await handle.stat();
    if (!stats.isFile() || stats.size > limit) return '';
    const buffer = Buffer.alloc(stats.size);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    return buffer.subarray(0, bytesRead).toString('utf8');
  } catch {
    return '';
  } finally {
    if (handle) await handle.close().catch(() => {});
  }
}

function normalizeDependencies(deps) {
  if (!deps || typeof deps !== 'object' || Array.isArray(deps)) return {};
  const result = {};
  for (const [name, version] of Object.entries(deps)) {
    if (typeof version === 'string' || typeof version === 'number') {
      result[name] = String(version);
    }
  }
  return result;
}

/**
 * Reads package.json dependencies and performs conservative static usage
 * detection across source and configuration files.
 */
export async function analyzeDependencies(rootDir, { files = null } = {}) {
  const root = path.resolve(rootDir);
  const packageJson = await readPackageJson(root);

  if (!packageJson) {
    return {
      hasPackageJson: false,
      production: {},
      development: {},
      productionCount: 0,
      developmentCount: 0,
      total: 0,
      unused: [],
    };
  }

  const production = normalizeDependencies(packageJson.dependencies);
  const development = normalizeDependencies(packageJson.devDependencies);
  const declared = { ...production, ...development };

  const candidates = files ?? (await analyzeStructure(root)).files;
  const used = new Set();

  // Bound concurrent reads on large projects.
  const queue = candidates.filter(isScannable);
  const CONCURRENCY = 16;
  let cursor = 0;

  async function worker() {
    while (cursor < queue.length) {
      const file = queue[cursor++];
      const content = await readCapped(file.absolutePath);
      if (!content) continue;

      const config = isConfigFile(file);
      const isStyle = STYLE_EXTENSIONS.has(file.extension.toLowerCase());
      let rawSpecifiers;
      if (isStyle) {
        rawSpecifiers = [...content.matchAll(CSS_IMPORT_RE)].map((match) => match[1]);
      } else if (config) {
        rawSpecifiers = [
          ...extractSpecifiers(content),
          ...[...content.matchAll(QUOTED_STRING_RE)].map((match) => match[1]),
        ];
      } else {
        rawSpecifiers = extractSpecifiers(content);
      }

      for (const raw of rawSpecifiers) {
        const pkg = normalizeSpecifier(raw);
        if (pkg && Object.hasOwn(declared, pkg)) used.add(pkg);
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, queue.length) }, () => worker()),
  );

  const unused = Object.entries(declared)
    .filter(([name]) => !used.has(name))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, version]) => ({
      name,
      version,
      scope: Object.hasOwn(production, name) ? 'production' : 'development',
    }));

  return {
    hasPackageJson: true,
    production,
    development,
    productionCount: Object.keys(production).length,
    developmentCount: Object.keys(development).length,
    total: Object.keys(declared).length,
    unused,
  };
}
