import path from 'node:path';
import { stat } from 'node:fs/promises';
import { analyzeProject } from './analyzers/project.js';
import { analyzeStructure } from './analyzers/structure.js';
import { analyzeDependencies } from './analyzers/dependencies.js';
import { analyzeLargeFiles } from './analyzers/large-files.js';
import { renderReport } from './reporters/terminal.js';

/**
 * Verifies that the target exists and is a directory.
 */
export async function validateDirectory(targetPath) {
  const resolved = path.resolve(targetPath);
  let info;
  try {
    info = await stat(resolved);
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(`Directory not found: ${targetPath}`);
    }
    if (error.code === 'EACCES' || error.code === 'EPERM') {
      throw new Error(`Permission denied: ${targetPath}`);
    }
    throw new Error(`Cannot access "${targetPath}": ${error.message}`);
  }

  if (!info.isDirectory()) {
    throw new Error(`Not a directory: ${targetPath}`);
  }
  return resolved;
}

/**
 * Runs all analyzers against a validated directory. Individual analyzer
 * failures are reported as warnings instead of aborting the whole report.
 */
export async function analyze(rootDir, { maxDepth = 3 } = {}) {
  const root = path.resolve(rootDir);
  const errors = [];
  let structure = null;
  let structureFailed = false;

  try {
    structure = await analyzeStructure(root, { maxDepth });
  } catch (error) {
    structureFailed = true;
    errors.push(`Structure analysis failed: ${error.message}`);
    structure = {
      totalFiles: 0,
      totalFolders: 0,
      extensionCounts: {},
      importantDirectories: [],
      rootFiles: [],
      files: [],
      tree: [`${path.basename(root)}/`],
    };
  }

  const tasks = [
    ['Project analysis', () => analyzeProject(root, {
      extensionCounts: structure.extensionCounts,
      rootFiles: structure.rootFiles,
    })],
    ['Dependency analysis', () => analyzeDependencies(root, {
      files: structureFailed ? null : structure.files,
    })],
    ['Large file analysis', () => analyzeLargeFiles(root, {
      files: structureFailed ? null : structure.files,
    })],
  ];

  const settled = await Promise.allSettled(tasks.map(([, task]) => task()));
  const output = {};

  settled.forEach((result, index) => {
    const [label] = tasks[index];
    if (result.status === 'fulfilled') {
      output[['project', 'dependencies', 'largeFiles'][index]] = result.value;
    } else {
      errors.push(`${label} failed: ${result.reason?.message ?? 'Unknown error'}`);
    }
  });

  return {
    root,
    project: output.project ?? {
      name: path.basename(root) || 'Unknown',
      description: 'Unknown',
      type: 'Unknown',
      framework: 'Unknown',
      packageManager: 'Unknown',
      languages: ['Unknown'],
      stack: [],
      hasPackageJson: false,
    },
    structure,
    dependencies: output.dependencies ?? {
      hasPackageJson: false,
      production: {},
      development: {},
      productionCount: 0,
      developmentCount: 0,
      total: 0,
      unused: [],
    },
    largeFiles: output.largeFiles ?? [],
    errors,
  };
}

/**
 * Convenience entry point: validates a path, analyzes it and prints the report.
 */
export async function run(targetPath, { out = process.stdout, maxDepth = 3 } = {}) {
  const root = await validateDirectory(targetPath);
  const results = await analyze(root, { maxDepth });
  renderReport(results, out);
  return results;
}
