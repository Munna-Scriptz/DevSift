import path from 'node:path';
import { readdir, stat } from 'node:fs/promises';
import { isIgnoredDirectory } from '../utils/ignore.js';

/**
 * Collects eligible file paths without reading file contents.
 * Symlinks are skipped so directory loops and duplicate counting cannot occur.
 */
async function collectFilePaths(root) {
  const results = [];
  const stack = [root];

  while (stack.length > 0) {
    const dirPath = stack.pop();
    let entries;

    try {
      entries = await readdir(dirPath, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const fullPath = path.join(dirPath, entry.name);

      if (entry.isDirectory()) {
        if (!isIgnoredDirectory(entry.name)) stack.push(fullPath);
      } else if (entry.isFile()) {
        results.push({
          name: entry.name,
          absolutePath: fullPath,
          relativePath: path.relative(root, fullPath).split(path.sep).join('/'),
        });
      }
    }
  }

  return results;
}

/**
 * Finds the largest files using metadata-only stat calls, sorted descending.
 */
export async function analyzeLargeFiles(rootDir, { limit = 10, files = null } = {}) {
  const root = path.resolve(rootDir);
  const candidates = files ?? (await collectFilePaths(root));
  const sized = [];
  const CONCURRENCY = 32;
  let cursor = 0;

  async function worker() {
    while (cursor < candidates.length) {
      const candidate = candidates[cursor++];
      try {
        const info = await stat(candidate.absolutePath);
        if (info.isFile()) {
          sized.push({
            name: candidate.name,
            relativePath: candidate.relativePath,
            size: info.size,
          });
        }
      } catch {
        // Inaccessible files are ignored rather than aborting the analysis.
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, candidates.length) }, () => worker()),
  );

  return sized
    .sort((a, b) => b.size - a.size || a.relativePath.localeCompare(b.relativePath))
    .slice(0, limit);
}
