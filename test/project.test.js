import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { analyzeProject, detectPackageManager } from '../src/analyzers/project.js';
import { detectTechnologies } from '../src/utils/detect-framework.js';
import { formatSize } from '../src/utils/format-size.js';
import { validateDirectory } from '../src/index.js';

async function fixture(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'devsift-project-'));
  t.after(async () => {
    await rm(dir, { recursive: true, force: true });
  });
  return dir;
}

test('detects project metadata, framework, package manager and languages', async (t) => {
  const dir = await fixture(t);
  await writeFile(
    path.join(dir, 'package.json'),
    JSON.stringify({
      name: 'sample-app',
      description: 'A sample frontend app',
      dependencies: { react: '^19.0.0', axios: '^1.7.0' },
      devDependencies: { vite: '^6.0.0', tailwindcss: '^4.0.0' },
    }),
  );
  await writeFile(path.join(dir, 'package-lock.json'), '{}');
  await mkdir(path.join(dir, 'src'));
  await writeFile(path.join(dir, 'src', 'App.jsx'), 'export default function App() {}');
  await writeFile(path.join(dir, 'src', 'styles.css'), 'body {}');

  const result = await analyzeProject(dir, {
    extensionCounts: { '.jsx': 1, '.css': 1 },
    rootFiles: ['package.json', 'package-lock.json'],
  });

  assert.equal(result.name, 'sample-app');
  assert.equal(result.description, 'A sample frontend app');
  assert.equal(result.type, 'Frontend');
  assert.equal(result.primaryFramework, 'React');
  assert.equal(result.framework, 'React + Vite');
  assert.equal(result.packageManager, 'npm');
  assert.deepEqual(result.languages, ['JavaScript', 'CSS']);
  assert.ok(result.stack.some((entry) => entry.name === 'Tailwind CSS' && entry.version === '^4.0.0'));
  assert.ok(result.libraries.some((entry) => entry.name === 'Axios'));
});

test('detects full-stack projects with multiple frameworks and lockfiles', async (t) => {
  const dir = await fixture(t);
  await writeFile(
    path.join(dir, 'package.json'),
    JSON.stringify({
      name: 'full-stack',
      dependencies: { next: '15.0.0', express: '4.21.0' },
    }),
  );
  await writeFile(path.join(dir, 'pnpm-lock.yaml'), '');

  const result = await analyzeProject(dir, { extensionCounts: { '.ts': 3 } });
  assert.equal(result.type, 'Full-stack');
  assert.equal(result.primaryFramework, 'Next.js');
  assert.equal(result.packageManager, 'pnpm');
  assert.deepEqual(result.languages, ['TypeScript']);
});

test('detectTechnologies uses config files when package.json is missing', () => {
  const result = detectTechnologies({ rootFiles: ['next.config.js', 'vite.config.ts'] });
  assert.equal(result.primaryFramework, 'Next.js');
  assert.equal(result.framework, 'Next.js + Vite');
  assert.equal(result.type, 'Full-stack');
});

test('detectPackageManager recognizes supported lockfiles', () => {
  assert.equal(detectPackageManager(['yarn.lock'], true), 'yarn');
  assert.equal(detectPackageManager(['bun.lockb'], true), 'bun');
  assert.equal(detectPackageManager(['package.json'], true), 'npm');
  assert.equal(detectPackageManager(['go.mod'], false), 'Unknown');
});

test('handles missing and invalid package.json gracefully', async (t) => {
  const dir = await fixture(t);
  const missing = await analyzeProject(dir);
  assert.equal(missing.hasPackageJson, false);
  assert.equal(missing.description, 'Unknown');
  assert.equal(missing.framework, 'Unknown');
  assert.equal(missing.type, 'Unknown');
  assert.equal(missing.packageManager, 'Unknown');
  assert.deepEqual(missing.languages, ['Unknown']);
  assert.ok(missing.name.length > 0);

  await writeFile(path.join(dir, 'package.json'), '{ not valid json');
  const invalid = await analyzeProject(dir);
  assert.equal(invalid.hasPackageJson, false);
});

test('validates target directories with helpful errors', async (t) => {
  const dir = await fixture(t);
  assert.equal(await validateDirectory(dir), path.resolve(dir));

  const file = path.join(dir, 'file.txt');
  await writeFile(file, 'hello');
  await assert.rejects(() => validateDirectory(file), /Not a directory/);

  await assert.rejects(
    () => validateDirectory(path.join(dir, 'does-not-exist')),
    /Directory not found/,
  );
});

test('formatSize supports Bytes, KB, MB and GB', () => {
  assert.equal(formatSize(0), '0 Bytes');
  assert.equal(formatSize(512), '512 Bytes');
  assert.equal(formatSize(24 * 1024), '24 KB');
  assert.equal(formatSize(2.4 * 1024 * 1024), '2.4 MB');
  assert.equal(formatSize(1.5 * 1024 * 1024 * 1024), '1.5 GB');
  assert.equal(formatSize(Number.NaN), 'Unknown');
});
