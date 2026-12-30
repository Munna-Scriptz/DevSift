import path from 'node:path';
import { readdir } from 'node:fs/promises';
import { isIgnoredDirectory } from '../utils/ignore.js';
import { getExtension } from '../utils/file-extensions.js';

export const IMPORTANT_DIRECTORIES = new Set([
  'src',
  'app',
  'pages',
  'components',
  'public',
  'static',
  'assets',
  'api',
  'server',
  'routes',
  'lib',
  'utils',
  'styles',
  'test',
  'tests',
  '__tests__',
  'e2e',
  'docs',
  'scripts',
  'config',
]);

function sortTreeEntries(entries) {
  return [...entries].sort((a, b) => {
    if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });
  });
}

function renderTree(rootNode) {
  const lines = [rootNode.name];

  function append(children, prefix) {
    const sorted = sortTreeEntries(children);
    for (let i = 0; i < sorted.length; i += 1) {
      const entry = sorted[i];
      const isLast = i === sorted.length - 1;
      lines.push(`${prefix}${isLast ? '└── ' : '├── '}${entry.name}${entry.type === 'dir' ? '/' : ''}`);
      if (entry.type === 'dir' && entry.children.length > 0) {
        append(entry.children, `${prefix}${isLast ? '    ' : '│   '}`);
      }
    }
  }

  append(rootNode.children, '');
  return lines;
}

/**
 * Recursively counts eligible files/folders, builds a depth-limited tree,
 * records the extension distribution and collects file paths for other analyzers.
 * Symlinks are never followed, preventing cycles and duplicate counting.
 */
export async function analyzeStructure(rootDir, { maxDepth = 3, ignore = [] } = {}) {
  const root = path.resolve(rootDir);
  const rootNode = {
    name: `${path.basename(root)}/`,
    type: 'dir',
    children: [],
  };

  let totalFiles = 0;
  let totalFolders = 0;
  const extensions = {};
  const importantDirectories = [];
  const rootFiles = [];
  const files = [];

  const stack = [{ dirPath: root, depth: 0, node: rootNode }];

  while (stack.length > 0) {
    const { dirPath, depth, node } = stack.pop();
    let entries;

    try {
      entries = await readdir(dirPath, { withFileTypes: true });
    } catch {
      // Unreadable directories are skipped without failing the whole analysis.
      continue;
    }

    // Keep traversal order stable regardless of filesystem ordering.
    entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }));

    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;

      const childDepth = depth + 1;
      const relativePath = path.relative(root, path.join(dirPath, entry.name)).split(path.sep).join('/');

      if (entry.isDirectory()) {
        if (isIgnoredDirectory(entry.name, ignore)) continue;

        totalFolders += 1;
        if (childDepth <= 2 && IMPORTANT_DIRECTORIES.has(entry.name.toLowerCase())) {
          importantDirectories.push(relativePath);
        }

        let childNode = null;
        if (childDepth <= maxDepth) {
          childNode = { name: entry.name, type: 'dir', children: [] };
          node.children.push(childNode);
        }

        stack.push({
          dirPath: path.join(dirPath, entry.name),
          depth: childDepth,
          node: childNode,
        });
      } else if (entry.isFile()) {
        totalFiles += 1;
        if (depth === 0) rootFiles.push(entry.name);

        const extension = getExtension(entry.name) || '(no extension)';
        extensions[extension] = (extensions[extension] || 0) + 1;

        files.push({
          name: entry.name,
          relativePath,
          absolutePath: path.join(dirPath, entry.name),
          extension,
        });

        if (childDepth <= maxDepth) {
          node.children.push({ name: entry.name, type: 'file', children: [] });
        }
      }
    }
  }

  const importantSet = new Set(importantDirectories);
  const topLevelImportant = importantDirectories
    .sort((a, b) => a.localeCompare(b))
    .filter((dir) => !importantSet.has(path.posix.dirname(dir)))
    .slice(0, 8);

  return {
    totalFiles,
    totalFolders,
    extensionCounts: extensions,
    importantDirectories: topLevelImportant,
    rootFiles,
    files,
    tree: renderTree(rootNode),
  };
}
