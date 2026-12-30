/**
 * Directories that are never traversed during analysis.
 * Case-insensitive matching keeps behavior consistent on Windows and macOS.
 */
export const IGNORED_DIRECTORIES = new Set([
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
]);

export function isIgnoredDirectory(name, extra = []) {
  const lower = String(name).toLowerCase();
  if (IGNORED_DIRECTORIES.has(lower)) return true;
  return extra.some((entry) => String(entry).toLowerCase() === lower);
}
