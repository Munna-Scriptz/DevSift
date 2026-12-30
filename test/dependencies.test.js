import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  analyzeDependencies,
  extractSpecifiers,
  normalizeSpecifier,
} from '../src/analyzers/dependencies.js';
import { run } from '../src/index.js';

async function fixture(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'devsift-deps-'));
  t.after(async () => {
    await rm(dir, { recursive: true, force: true });
  });
  return dir;
}

async function write(pathname, content = '') {
  await mkdir(path.dirname(pathname), { recursive: true });
  await writeFile(pathname, content);
}

test('normalizeSpecifier handles scoped packages, subpaths, built-ins and relative imports', () => {
  assert.equal(normalizeSpecifier('react'), 'react');
  assert.equal(normalizeSpecifier('react/jsx-runtime'), 'react');
  assert.equal(normalizeSpecifier('@scope/pkg/sub/file.js'), '@scope/pkg');
  assert.equal(normalizeSpecifier('node:fs'), null);
  assert.equal(normalizeSpecifier('fs'), null);
  assert.equal(normalizeSpecifier('./local'), null);
  assert.equal(normalizeSpecifier('../utils'), null);
  assert.equal(normalizeSpecifier('#internal/alias'), null);
});

test('extractSpecifiers finds static, side-effect, require and dynamic imports', () => {
  const code = `
    import React, { useState } from 'react';
    import 'global-polyfill';
    const lodash = require('lodash/get');
    const mod = await import('@tanstack/react-query');
    const resolved = require.resolve('debug');
    export { something } from './local.js';
  `;
  const specifiers = extractSpecifiers(code);
  assert.ok(specifiers.includes('react'));
  assert.ok(specifiers.includes('global-polyfill'));
  assert.ok(specifiers.includes('lodash/get'));
  assert.ok(specifiers.includes('@tanstack/react-query'));
  assert.ok(specifiers.includes('debug'));
  assert.ok(specifiers.includes('./local.js'));
});

test('extracts dependencies and detects potentially unused ones', async (t) => {
  const dir = await fixture(t);
  await write(
    path.join(dir, 'package.json'),
    JSON.stringify({
      name: 'dep-fixture',
      dependencies: {
        react: '^19.0.0',
        '@scope/used': '1.0.0',
        '@scope/unused': '2.0.0',
        'unused-prod': '3.0.0',
      },
      devDependencies: {
        vite: '^6.0.0',
        'unused-dev': '1.2.3',
      },
    }),
  );
  await write(
    path.join(dir, 'src', 'index.js'),
    `
      import React from 'react';
      import { helper } from '@scope/used/subpath';
      const fs = require('node:fs');
      const lazy = import('vite');
    `,
  );

  const result = await analyzeDependencies(dir);
  assert.equal(result.hasPackageJson, true);
  assert.equal(result.productionCount, 4);
  assert.equal(result.developmentCount, 2);
  assert.equal(result.total, 6);
  assert.deepEqual(
    result.unused.map((item) => [item.name, item.scope]),
    [
      ['@scope/unused', 'production'],
      ['unused-dev', 'development'],
      ['unused-prod', 'production'],
    ],
  );
});

test('recognizes references in supported configuration files', async (t) => {
  const dir = await fixture(t);
  await write(
    path.join(dir, 'package.json'),
    JSON.stringify({
      dependencies: { tailwindcss: '4.0.0' },
      devDependencies: { '@vitejs/plugin-react': '4.0.0', 'unused-tool': '1.0.0' },
    }),
  );
  await write(
    path.join(dir, 'vite.config.js'),
    `import react from '@vitejs/plugin-react'; export default { plugins: [react()] };`,
  );
  await write(path.join(dir, 'tailwind.config.js'), `module.exports = { content: [] };`);
  await write(path.join(dir, 'tsconfig.json'), `{ "extends": "tailwindcss/tsconfig.json" }`);

  const result = await analyzeDependencies(dir);
  assert.deepEqual(result.unused.map((item) => item.name), ['unused-tool']);
});

test('recognizes package references in CSS @import statements', async (t) => {
  const dir = await fixture(t);
  await write(
    path.join(dir, 'package.json'),
    JSON.stringify({ dependencies: { tailwindcss: '4.0.0', 'unused-style': '1.0.0' } }),
  );
  await write(path.join(dir, 'src', 'index.css'), `@import 'tailwindcss';\n@import './local.css';`);

  const result = await analyzeDependencies(dir);
  assert.deepEqual(result.unused.map((item) => item.name), ['unused-style']);
});

test('returns empty results when package.json is missing', async (t) => {
  const dir = await fixture(t);
  await write(path.join(dir, 'index.js'), `import 'react';`);

  const result = await analyzeDependencies(dir);
  assert.equal(result.hasPackageJson, false);
  assert.equal(result.total, 0);
  assert.deepEqual(result.unused, []);
});

test('skips oversized files when scanning for references', async (t) => {
  const dir = await fixture(t);
  await write(
    path.join(dir, 'package.json'),
    JSON.stringify({ dependencies: { 'huge-only': '1.0.0', used: '1.0.0' } }),
  );
  await write(path.join(dir, 'src', 'app.js'), `import 'used';`);
  await write(path.join(dir, 'src', 'big.js'), `import 'huge-only';\n${' '.repeat(600 * 1024)}`);

  const result = await analyzeDependencies(dir);
  assert.deepEqual(result.unused.map((item) => item.name), ['huge-only']);
});

test('run reports helpful errors for invalid paths', async (t) => {
  const dir = await fixture(t);
  const chunks = [];
  await assert.rejects(
    () => run(path.join(dir, 'missing'), { out: { write: (s) => chunks.push(s) } }),
    /Directory not found/,
  );
  assert.equal(chunks.length, 0);
});
