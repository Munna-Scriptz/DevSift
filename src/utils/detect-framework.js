/**
 * Known technologies identified from package.json dependencies and root config files.
 * `priority` orders the primary framework label (higher wins).
 */
export const TECHNOLOGY_CATALOG = Object.freeze({
  // Frontend / full-stack frameworks
  next: { name: 'Next.js', category: 'framework', projectType: 'Full-stack', priority: 100 },
  nuxt: { name: 'Nuxt', category: 'framework', projectType: 'Full-stack', priority: 99 },
  '@sveltejs/kit': { name: 'SvelteKit', category: 'framework', projectType: 'Full-stack', priority: 98 },
  '@angular/core': { name: 'Angular', category: 'framework', projectType: 'Frontend', priority: 97 },
  astro: { name: 'Astro', category: 'framework', projectType: 'Frontend', priority: 96 },
  react: { name: 'React', category: 'framework', projectType: 'Frontend', priority: 90 },
  vue: { name: 'Vue', category: 'framework', projectType: 'Frontend', priority: 89 },
  svelte: { name: 'Svelte', category: 'framework', projectType: 'Frontend', priority: 88 },

  // Backend frameworks
  '@nestjs/core': { name: 'NestJS', category: 'framework', projectType: 'Backend', priority: 85 },
  express: { name: 'Express', category: 'framework', projectType: 'Backend', priority: 84 },
  fastify: { name: 'Fastify', category: 'framework', projectType: 'Backend', priority: 83 },

  // Build tools and core tooling
  vite: { name: 'Vite', category: 'tool', priority: 70 },
  '@angular/cli': { name: 'Angular CLI', category: 'tool', priority: 69 },
  webpack: { name: 'Webpack', category: 'tool', priority: 68 },
  typescript: { name: 'TypeScript', category: 'tool', priority: 65 },
  esbuild: { name: 'esbuild', category: 'tool', priority: 64 },

  // Notable libraries
  tailwindcss: { name: 'Tailwind CSS', category: 'library' },
  'react-router-dom': { name: 'React Router', category: 'library' },
  'vue-router': { name: 'Vue Router', category: 'library' },
  pinia: { name: 'Pinia', category: 'library' },
  redux: { name: 'Redux', category: 'library' },
  '@reduxjs/toolkit': { name: 'Redux Toolkit', category: 'library' },
  '@tanstack/react-query': { name: 'TanStack Query', category: 'library' },
  axios: { name: 'Axios', category: 'library' },
  zod: { name: 'Zod', category: 'library' },
  mongoose: { name: 'Mongoose', category: 'library' },
  prisma: { name: 'Prisma', category: 'library' },
  'socket.io': { name: 'Socket.IO', category: 'library' },
  jest: { name: 'Jest', category: 'library' },
  vitest: { name: 'Vitest', category: 'library' },
  playwright: { name: 'Playwright', category: 'library' },
  eslint: { name: 'ESLint', category: 'library' },
  sass: { name: 'Sass', category: 'library' },
});

const CONFIG_SIGNALS = [
  [/^next\.config\.(js|mjs|cjs|ts)$/i, 'next'],
  [/^nuxt\.config\.(js|mjs|cjs|ts)$/i, 'nuxt'],
  [/^angular\.json$/i, '@angular/core'],
  [/^astro\.config\.(js|mjs|cjs|ts)$/i, 'astro'],
  [/^svelte\.config\.(js|mjs|cjs|ts)$/i, 'svelte'],
  [/^vite\.config\.(js|mjs|cjs|ts)$/i, 'vite'],
];

/**
 * Detects primary framework, relevant stack entries, important libraries and
 * project type from declared packages and root configuration files.
 */
export function detectTechnologies({
  dependencies = {},
  devDependencies = {},
  rootFiles = [],
  packageJson = null,
} = {}) {
  const declared = { ...dependencies, ...devDependencies };
  const detected = new Map();

  for (const [pkg, meta] of Object.entries(TECHNOLOGY_CATALOG)) {
    if (Object.hasOwn(declared, pkg)) {
      detected.set(pkg, {
        ...meta,
        packageName: pkg,
        version: declared[pkg] || 'Unknown',
      });
    }
  }

  // Config files act as fallback signals (also useful without package.json).
  for (const [pattern, pkg] of CONFIG_SIGNALS) {
    if (!detected.has(pkg) && rootFiles.some((file) => pattern.test(file))) {
      const meta = TECHNOLOGY_CATALOG[pkg];
      detected.set(pkg, { ...meta, packageName: pkg, version: 'Unknown' });
    }
  }

  const entries = [...detected.values()].sort(
    (a, b) => (b.priority ?? 0) - (a.priority ?? 0) || a.name.localeCompare(b.name),
  );

  const frameworks = entries.filter((entry) => entry.category === 'framework');
  const tools = entries.filter((entry) => entry.category === 'tool');
  const libraries = entries.filter((entry) => entry.category === 'library');

  // Show the primary framework plus up to two supporting frameworks/tools.
  const headline = [...frameworks.slice(0, 2), ...tools.slice(0, 2)].slice(0, 3);

  const types = new Set(frameworks.map((entry) => entry.projectType).filter(Boolean));
  let projectType = 'Unknown';
  if (types.has('Full-stack')) {
    projectType = 'Full-stack';
  } else if (types.has('Frontend') && types.has('Backend')) {
    projectType = 'Full-stack';
  } else if (types.has('Frontend')) {
    projectType = 'Frontend';
  } else if (types.has('Backend')) {
    projectType = 'Backend';
  } else if (packageJson?.bin) {
    projectType = 'CLI';
  }

  return {
    primaryFramework: frameworks[0]?.name ?? tools[0]?.name ?? 'Unknown',
    framework: headline.length > 0 ? headline.map((entry) => entry.name).join(' + ') : 'Unknown',
    type: projectType,
    stack: [...frameworks, ...tools, ...libraries].map(({ name, version, category }) => ({
      name,
      version,
      category,
    })),
    libraries: libraries.map(({ name, version }) => ({ name, version })),
  };
}
