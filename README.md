# DevSift

**Understand your codebase. Find what matters.**

DevSift is a lightweight, local-only command-line tool that inspects a development project and prints a clean terminal report: project metadata, detected technologies, statistics, dependency usage hints, large files, extension distribution, and a compact folder tree.

No configuration, no network calls, and no changes to the project you analyze.

## Features

- **Project detection** — name, description, package manager, project type, primary framework, relevant technologies, and programming languages.
- **Folder structure analysis** — total files and folders, readable depth-limited tree, extension distribution, and important directories. Counts include all nested files even when the displayed tree is truncated.
- **Dependency analysis** — production/development counts and conservative static checks for potentially unused packages.
- **Large file detection** — the 10 largest files with human-readable sizes (Bytes, KB, MB, GB), using metadata-only `stat` calls.
- **Polished terminal report** — subtle colors, consistent headings, and layout that adapts to narrow terminals.
- **Cross-platform** — works on Windows, macOS, and Linux with Node.js 18+.

## Installation

### Run without installing

```bash
npx devsift
npx devsift ./my-project
```

### Install globally

```bash
npm install -g devsift
devsift
```

### Install from a local clone

```bash
git clone https://github.com/Munna-Scriptz/DevSift
cd devsift
npm install
npm link
devsift ./my-project
```

## Usage

```bash
# Analyze the current directory
devsift

# Analyze a specific directory (relative path)
devsift ./my-project

# Analyze an absolute path (quote paths with spaces)
devsift "C:/Users/Username/Desktop/my project"

# Help and version
devsift --help
devsift --version
```

DevSift never writes to or modifies the analyzed directory. Invalid or missing paths print a helpful error and exit with status code `1`.

## Supported technologies

Detected from `package.json` dependencies and root configuration files:

| Category | Technologies |
| --- | --- |
| Frontend / full-stack | React, Next.js, Vue, Nuxt, Angular, Svelte, SvelteKit, Astro |
| Backend | Node.js, Express, NestJS, Fastify |
| Tooling & libraries | Vite, TypeScript, Webpack, Tailwind CSS, React Router, Vue Router, Pinia, Redux Toolkit, TanStack Query, Axios, Zod, Mongoose, Prisma, Socket.IO, Jest, Vitest, Playwright, ESLint, Sass |
| Languages | JavaScript, TypeScript, Python, PHP, Go, Rust, Java, HTML, CSS |
| Package managers | npm, pnpm, yarn, bun (inferred from lockfiles) |

A project can report several frameworks and tools at once (for example `React + Vite` or `Next.js + Express`). Undetectable fields show `Unknown`.

## Example output

```text
  DevSift
  Understand your codebase. Find what matters.

PROJECT OVERVIEW
─────────────────────────────────────
  Name         my-react-app
  Description  Sample React frontend
  Type         Frontend
  Framework    React + Vite
  Package      npm
  Languages    JavaScript, HTML, CSS
  Files        10
  Folders      3

TECHNOLOGY STACK
─────────────────────────────────────
  React         ^19.0.0
  Vite          ^6.0.0
  Axios         ^1.7.0
  Tailwind CSS  ^4.0.0

DEPENDENCIES
─────────────────────────────────────
  Production          4
  Development         4
  Total               8
  Potentially unused  2

POTENTIALLY UNUSED
─────────────────────────────────────
  left-pad
  unused-dev (dev)
  Static check only — verify before removing.

LARGEST FILES
─────────────────────────────────────
  src/data/large.json                                                 117 KB
  package.json                                                        252 Bytes

FILE DISTRIBUTION
─────────────────────────────────────
  .json               3
  .jsx                3
  .js                 2

PROJECT STRUCTURE
─────────────────────────────────────
  Key directories  src

  my-react-app/
  ├── src/
  │   ├── components/
  │   │   └── Header.jsx
  │   └── App.jsx
  ├── package.json
  └── vite.config.js

  ✓ Analysis completed successfully.
```

Values come from actual project analysis; your output will reflect your own files and packages.

## How it works

1. **Structure scan** (`src/analyzers/structure.js`) traverses the target asynchronously with `fs.promises.readdir`, skipping ignored directories (`node_modules`, `.git`, `.next`, `.nuxt`, `.output`, `dist`, `build`, `coverage`, `.vercel`, `.cache`, `.turbo`) and all symlinks. It counts every eligible file, records extensions, and builds a tree limited to 3 levels.
2. **Project detection** (`src/analyzers/project.js`, `src/utils/detect-framework.js`) parses `package.json` and root config files, checks lockfiles, and maps dependencies to known technologies.
3. **Dependency analysis** (`src/analyzers/dependencies.js`) extracts ES module imports/exports, CommonJS `require`, dynamic `import()`, `require.resolve()`, CSS `@import`/`@use`, and quoted references in supported config files. Specifiers are normalized (scoped packages and subpaths included) and compared against declared packages. Node.js built-ins, relative paths, and `#aliases` are ignored.
4. **Large files** (`src/analyzers/large-files.js`) uses `fs.promises.stat` only — file contents are never read to determine size.
5. **Reporting** (`src/reporters/terminal.js`) formats the results with Commander, Chalk, and Ora. Analyzers run via `Promise.allSettled`, so a failure in one analyzer becomes a warning instead of aborting the report.

### Known limitations

- **Potentially unused is a hint, not a verdict.** Static analysis cannot understand computed dynamic imports (`import(variable)`), `eval`, transitive imports, peer-dependency requirements, runtime plugins, or packages referenced only by tooling that isn't scanned. Aliases may hide real usage, and config-file string matching can miss unusual setups. Always verify before removing a dependency.
- Only `package.json` dependencies are analyzed; Python, Go, Rust, Java, and PHP manifests are not parsed for dependencies.
- Files larger than 512 KB are skipped during reference scanning; all files are still counted and included in large-file detection.
- Symlinks (files and directories) are skipped entirely to prevent cycles and duplicate counting.
- The displayed folder tree is limited to 3 levels and 40 lines; counts and large-file results cover the full tree.
- Technology detection relies on a curated catalog of well-known packages and root config files, so uncommon packages show as `Unknown`.
- Unreadable directories/files are skipped gracefully and produce no crash.
- DevSift never executes scripts, installs packages, or modifies the target project.

## Development setup

Requires Node.js 18 or newer.

```bash
git clone <your-repo-url> devsift
cd devsift
npm install
npm start          # analyze the current directory
npm start ./sample # analyze another directory
```

### Project structure

```text
devsift/
├── src/
│   ├── analyzers/
│   │   ├── project.js
│   │   ├── structure.js
│   │   ├── dependencies.js
│   │   └── large-files.js
│   ├── reporters/
│   │   └── terminal.js
│   ├── utils/
│   │   ├── ignore.js
│   │   ├── format-size.js
│   │   ├── detect-framework.js
│   │   └── file-extensions.js
│   ├── cli.js
│   └── index.js
├── test/
│   ├── project.test.js
│   ├── structure.test.js
│   └── dependencies.test.js
├── package.json
├── README.md
├── LICENSE
└── .gitignore
```

### Testing

Tests use the built-in `node:test` runner and isolated temporary directories:

```bash
npm test
```

To run a single test file:

```bash
node --test test/structure.test.js
```

## Contributing

Issues and pull requests are welcome. Keep changes small, focused, and consistent with the existing modular structure. Add or update `node:test` cases for behavior changes, and run `npm test` before submitting. Please do not add AI features, network services, or automatic dependency removal — DevSift is intentionally local and minimal.

## License

MIT — see [LICENSE](LICENSE).
