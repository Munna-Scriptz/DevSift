import path from 'node:path';

export const EXTENSION_LANGUAGES = Object.freeze({
  '.js': 'JavaScript',
  '.mjs': 'JavaScript',
  '.cjs': 'JavaScript',
  '.jsx': 'JavaScript',
  '.ts': 'TypeScript',
  '.mts': 'TypeScript',
  '.cts': 'TypeScript',
  '.tsx': 'TypeScript',
  '.py': 'Python',
  '.php': 'PHP',
  '.go': 'Go',
  '.rs': 'Rust',
  '.java': 'Java',
  '.html': 'HTML',
  '.htm': 'HTML',
  '.css': 'CSS',
  '.scss': 'CSS',
  '.sass': 'CSS',
  '.less': 'CSS',
  '.vue': 'Vue',
  '.svelte': 'Svelte',
  '.astro': 'Astro',
  '.json': 'JSON',
  '.md': 'Markdown',
  '.yaml': 'YAML',
  '.yml': 'YAML',
  '.toml': 'TOML',
  '.xml': 'XML',
  '.sh': 'Shell',
  '.sql': 'SQL',
});

/** Programming languages recognized as "Languages" in the project overview. */
export const SUPPORTED_LANGUAGES = new Set([
  'JavaScript',
  'TypeScript',
  'Python',
  'PHP',
  'Go',
  'Rust',
  'Java',
  'HTML',
  'CSS',
]);

const LANGUAGE_ORDER = new Map([...SUPPORTED_LANGUAGES].map((lang, index) => [lang, index]));

const CONFIG_LANGUAGE_SIGNALS = [
  [/^tsconfig(\..+)?\.json$/i, 'TypeScript'],
  [/^go\.mod$/i, 'Go'],
  [/^cargo\.toml$/i, 'Rust'],
  [/^(pom\.xml|build\.gradle|build\.gradle\.kts)$/i, 'Java'],
  [/^composer\.json$/i, 'PHP'],
  [/^(requirements\.txt|pyproject\.toml|setup\.py|pipfile)$/i, 'Python'],
  [/^package\.json$/i, 'JavaScript'],
];

export function getExtension(filename) {
  const base = path.basename(String(filename)).toLowerCase();
  const dot = base.lastIndexOf('.');
  if (dot <= 0 || dot === base.length - 1) return '';
  return base.slice(dot);
}

export function getLanguageForExtension(extension) {
  return EXTENSION_LANGUAGES[String(extension).toLowerCase()] || null;
}

/**
 * Derives programming languages from the file extension distribution, with
 * fallback signals from root configuration files (e.g. go.mod, Cargo.toml).
 */
export function detectLanguages(extensionCounts = {}, rootFiles = []) {
  const counts = new Map();

  for (const [ext, count] of Object.entries(extensionCounts)) {
    const language = getLanguageForExtension(ext);
    if (language && SUPPORTED_LANGUAGES.has(language)) {
      counts.set(language, (counts.get(language) || 0) + count);
    }
  }

  const hasCodeExtensions = counts.size > 0;
  for (const [pattern, language] of CONFIG_LANGUAGE_SIGNALS) {
    // package.json is only a JavaScript signal when no code files were found.
    if (language === 'JavaScript' && hasCodeExtensions) continue;
    if (rootFiles.some((file) => pattern.test(file))) {
      counts.set(language, (counts.get(language) || 0) + 0.5);
    }
  }

  return [...counts.entries()]
    .sort(
      (a, b) =>
        b[1] - a[1] ||
        (LANGUAGE_ORDER.get(a[0]) ?? 99) - (LANGUAGE_ORDER.get(b[0]) ?? 99) ||
        a[0].localeCompare(b[0]),
    )
    .map(([language]) => language);
}
