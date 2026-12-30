import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { analyzeStructure } from '../src/analyzers/structure.js';
import { analyzeLargeFiles } from '../src/analyzers/large-files.js';
import { isIgnoredDirectory } from '../src/utils/ignore.js';

async function fixture(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'devsift-structure-'));
  t.after(async () => {
    await rm(dir, { recursive: true, force: true });
  });
  return dir;
}

async function write(pathname, content = '') {
  await mkdir(path.dirname(pathname), { recursive: true });
  await writeFile(pathname, content);
}

test('isIgnoredDirectory matches all default ignored directories case-insensitively', () => {
  for (const name of [
    'node_modules',
    '.git',
    '.next',
    '.nuxt',
    '.output',
    'dist',
    'build',
    'coverage',
    '.vercel',
    '.cache',
    '.turbo',
    'NODE_MODULES',
  ]) {
    assert.equal(isIgnoredDirectory(name), true, name);
  }
  assert.equal(isIgnoredDirectory('src'), false);
});

test('counts all eligible files and skips ignored directories', async (t) => {
  const dir = await fixture(t);
  await write(path.join(dir, 'package.json'), '{}');
  await write(path.join(dir, 'src', 'index.js'));
  await write(path.join(dir, 'src', 'components', 'Button.jsx'));
  await write(path.join(dir, 'src', 'components', 'Button.css'));
  await write(path.join(dir, 'public', 'logo.svg'));
  await write(path.join(dir, 'node_modules', 'left-pad', 'index.js'));
  await write(path.join(dir, '.git', 'HEAD'));
  await write(path.join(dir, 'dist', 'bundle.js'));
  await write(path.join(dir, '.next', 'cache', 'page.js'));
  await write(path.join(dir, 'coverage', 'report.json'));

  const result = await analyzeStructure(dir);

  // 5 eligible files: package.json, index.js, Button.jsx, Button.css, logo.svg
  assert.equal(result.totalFiles, 5);
  assert.equal(result.totalFolders, 3); // src, src/components, public (ignored excluded)
  assert.deepEqual(result.extensionCounts, {
    '.json': 1,
    '.js': 1,
    '.jsx': 1,
    '.css': 1,
    '.svg': 1,
  });
  assert.ok(result.importantDirectories.includes('src'));
  assert.ok(result.importantDirectories.includes('public'));
  assert.ok(!result.files.some((file) => file.relativePath.includes('node_modules')));
  assert.ok(!result.files.some((file) => file.relativePath.includes('dist')));
});

test('limits displayed tree depth while counting deeper files', async (t) => {
  const dir = await fixture(t);
  await write(path.join(dir, 'a', 'b', 'c', 'd', 'deep.js'));
  await write(path.join(dir, 'a', 'b', 'middle.ts'));
  await write(path.join(dir, 'root.js'));

  const result = await analyzeStructure(dir, { maxDepth: 3 });

  assert.equal(result.totalFiles, 3);
  assert.equal(result.totalFolders, 4);
  assert.ok(!result.tree.join('\n').includes('d/'));
  assert.ok(!result.tree.join('\n').includes('deep.js'));
  assert.ok(result.tree.join('\n').includes('middle.ts'));
  assert.ok(result.tree[0].endsWith('/'));

  // Directories must be sorted before files at the same level.
  const rootChildren = result.tree
    .slice(1)
    .filter((line) => /^[├└]── /.test(line))
    .map((line) => (line.trim().endsWith('/') ? 'dir' : 'file'));
  assert.deepEqual(rootChildren, ['dir', 'file']);
});

test('does not follow directory symlinks and avoids duplicate counting', async (t) => {
  const dir = await fixture(t);
  const real = path.join(dir, 'src');
  await write(path.join(real, 'real.js'));
  let symlinksSupported = true;
  try {
    await symlink(real, path.join(dir, 'src-link'), 'junction');
    await symlink(path.join(real, 'real.js'), path.join(dir, 'link.js'), 'file');
  } catch {
    symlinksSupported = false;
  }
  if (!symlinksSupported) {
    t.skip('symlink creation is not permitted in this environment');
    return;
  }

  const result = await analyzeStructure(dir);
  assert.equal(result.totalFiles, 1);
  assert.equal(result.totalFolders, 1);
  assert.equal(result.files[0].relativePath, 'src/real.js');
});

test('finds the 10 largest files sorted from largest to smallest', async (t) => {
  const dir = await fixture(t);
  for (let i = 1; i <= 12; i += 1) {
    await write(path.join(dir, 'data', `file-${String(i).padStart(2, '0')}.bin`), 'x'.repeat(i * 100));
  }
  await write(path.join(dir, 'node_modules', 'huge.bin'), 'y'.repeat(100000));

  const largest = await analyzeLargeFiles(dir);
  assert.equal(largest.length, 10);
  assert.equal(largest[0].name, 'file-12.bin');
  assert.equal(largest[0].size, 1200);
  for (let i = 1; i < largest.length; i += 1) {
    assert.ok(largest[i - 1].size >= largest[i].size);
  }
  assert.ok(!largest.some((file) => file.relativePath.includes('node_modules')));
});

test('large file analysis handles empty directories and missing files gracefully', async (t) => {
  const dir = await fixture(t);
  assert.deepEqual(await analyzeLargeFiles(dir), []);
  assert.equal((await analyzeStructure(dir)).totalFiles, 0);
});
