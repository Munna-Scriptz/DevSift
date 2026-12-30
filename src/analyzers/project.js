import path from 'node:path';
import { readdir, readFile } from 'node:fs/promises';
import { detectTechnologies } from '../utils/detect-framework.js';
import { detectLanguages } from '../utils/file-extensions.js';

const PACKAGE_MANAGERS = [
  ['package-lock.json', 'npm'],
  ['pnpm-lock.yaml', 'pnpm'],
  ['yarn.lock', 'yarn'],
  ['bun.lockb', 'bun'],
  ['bun.lock', 'bun'],
];

/**
 * Reads and parses package.json without throwing on missing or malformed files.
 * Returns null when the file is absent or invalid.
 */
export async function readPackageJson(rootDir) {
  try {
    const raw = await readFile(path.join(rootDir, 'package.json'), 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function detectPackageManager(rootFiles = [], hasPackageJson = false) {
  const names = new Set(rootFiles.map((file) => String(file).toLowerCase()));
  for (const [lockfile, manager] of PACKAGE_MANAGERS) {
    if (names.has(lockfile)) return manager;
  }
  return hasPackageJson ? 'npm' : 'Unknown';
}

/**
 * Detects project metadata, package manager, project type, technologies and languages.
 */
export async function analyzeProject(rootDir, { extensionCounts = {}, rootFiles = null } = {}) {
  const root = path.resolve(rootDir);
  let rootEntries = rootFiles;

  if (!rootEntries) {
    try {
      const dirents = await readdir(root, { withFileTypes: true });
      rootEntries = dirents.filter((entry) => entry.isFile()).map((entry) => entry.name);
    } catch {
      rootEntries = [];
    }
  }

  const packageJson = await readPackageJson(root);
  const dependencies =
    packageJson?.dependencies && typeof packageJson.dependencies === 'object'
      ? packageJson.dependencies
      : {};
  const devDependencies =
    packageJson?.devDependencies && typeof packageJson.devDependencies === 'object'
      ? packageJson.devDependencies
      : {};

  const technologies = detectTechnologies({
    dependencies,
    devDependencies,
    rootFiles: rootEntries,
    packageJson,
  });

  const languages = detectLanguages(extensionCounts, rootEntries);

  return {
    name:
      typeof packageJson?.name === 'string' && packageJson.name.trim()
        ? packageJson.name.trim()
        : path.basename(root) || 'Unknown',
    description:
      typeof packageJson?.description === 'string' && packageJson.description.trim()
        ? packageJson.description.trim()
        : 'Unknown',
    type: technologies.type,
    framework: technologies.framework,
    primaryFramework: technologies.primaryFramework,
    stack: technologies.stack,
    libraries: technologies.libraries,
    packageManager: detectPackageManager(rootEntries, Boolean(packageJson)),
    languages: languages.length > 0 ? languages : ['Unknown'],
    hasPackageJson: Boolean(packageJson),
  };
}
