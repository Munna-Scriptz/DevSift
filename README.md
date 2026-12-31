

<div align="center">

# DevSift

**Understand your codebase. Find what matters.**

A lightweight CLI tool to inspect development projects and generate structured terminal reports.

[![npm version](https://img.shields.io/npm/v/devsift?style=flat-square)](https://www.npmjs.com/package/devsift)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?style=flat-square&logo=node.js)](https://nodejs.org/)
[![License](https://img.shields.io/badge/License-MIT-blue?style=flat-square)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/Munna-Scriptz/DevSift?style=flat-square&logo=github)](https://github.com/Munna-Scriptz/DevSift/stargazers)
[![GitHub issues](https://img.shields.io/github/issues/Munna-Scriptz/DevSift?style=flat-square)](https://github.com/Munna-Scriptz/DevSift/issues)
[![Made by Munna-Scriptz](https://img.shields.io/badge/Made%20by-Munna--Scriptz-181717?style=flat-square&logo=github)](https://github.com/Munna-Scriptz)

[Features](#features) · [Installation](#installation) · [Usage](#usage) · [Technologies](#supported-technologies) · [Contributing](#contributing)

</div>

---

## Overview

DevSift analyzes a project and generates a terminal report covering:

- Project metadata and detected technologies
- Programming languages and file distribution
- Folder structure and project statistics
- Production and development dependencies
- Potentially unused dependencies
- The 10 largest files

**Local-first:** No network requests during analysis, no script execution, and no modifications to your project.

## Features

| Feature | Description |
| --- | --- |
| Project Detection | Identifies project type, frameworks, languages, and package manager. |
| Structure Analysis | Counts files and folders, detects important directories, and displays a folder tree. |
| Dependency Analysis | Reports dependencies and potential unused packages through static analysis. |
| Large File Detection | Finds the 10 largest files with human-readable sizes. |
| File Statistics | Shows extension distribution and project composition. |
| Terminal Report | Clean formatting, subtle colors, and responsive layouts. |
| Cross-platform | Supports Windows, macOS, and Linux. |

## Installation

**Run with npx**

```bash
npx devsift
```

Analyze a specific project:

```bash
npx devsift ./my-project
```

**Install globally**

```bash
npm install -g devsift
devsift
```

**Install from source**

```bash
git clone https://github.com/Munna-Scriptz/DevSift.git
cd DevSift
npm install
npm link
```

> npm/npx may require internet access to download the package. Project analysis runs locally.

## Usage

```bash
# Analyze the current directory
devsift

# Analyze a specific project
devsift ./my-project

# Analyze an absolute path
devsift "C:/Users/Username/Desktop/my project"

# Display help and version
devsift --help
devsift --version
```

Invalid or missing paths produce a helpful error and exit with status code `1`.

## Supported Technologies

| Category | Technologies |
| --- | --- |
| Frontend | React, Next.js, Vue, Nuxt, Angular, Svelte, SvelteKit, Astro |
| Backend | Node.js, Express, NestJS, Fastify |
| Build tools | Vite, TypeScript, Webpack |
| Styling | Tailwind CSS, Sass |
| State management | Redux Toolkit, Pinia |
| Routing | React Router, Vue Router |
| Data fetching | TanStack Query, Axios |
| Database / ORM | Mongoose, Prisma |
| Validation | Zod |
| Real-time | Socket.IO |
| Testing | Jest, Vitest, Playwright |
| Code quality | ESLint |
| Languages | JavaScript, TypeScript, Python, PHP, Go, Rust, Java, HTML, CSS |
| Package managers | npm, pnpm, yarn, bun |

Detection is based on `package.json` dependencies and root configuration files. Multiple frameworks and tools can be detected together.

## Example Output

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
  src/data/large.json       117 KB
  package.json              252 Bytes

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

*Sample values are illustrative. Actual results depend on the analyzed project.*

## How It Works

DevSift uses five modular analyzers and reporting components:

| Component | Responsibility |
| --- | --- |
| `structure.js` | Scans directories, counts files, and builds the folder tree. |
| `project.js` | Detects project metadata and configuration. |
| `dependencies.js` | Checks package references against declared dependencies. |
| `large-files.js` | Finds large files using `fs.promises.stat`. |
| `terminal.js` | Formats and displays the final report. |

Analyzers run with `Promise.allSettled`, so an individual analyzer failure does not necessarily stop the entire report.

## Known Limitations

- **Unused dependency detection is heuristic.** Dynamic imports, runtime plugins, `eval`, peer dependencies, and unscanned tooling can produce false positives.
- Only `package.json` dependencies are analyzed. Other language-specific dependency manifests are not supported.
- Files larger than 512 KB are skipped during dependency reference scanning, but are still counted and checked for size.
- Symlinks are skipped to prevent cycles and duplicate counting.
- The displayed tree is limited to 3 levels and 40 lines. Overall counts cover the full eligible tree.
- Technology detection relies on a curated catalog. Unrecognized technologies may appear as `Unknown`.
- Unreadable files and directories are skipped gracefully.

**Always verify potentially unused dependencies before removing them.**

## Development

**Requirements:** Node.js 18+ and npm.

```bash
git clone https://github.com/Munna-Scriptz/DevSift.git
cd DevSift
npm install
```

Run locally:

```bash
npm start
npm start ./sample
```

### Project Structure

```text
DevSift/
├── src/
│   ├── analyzers/
│   │   ├── project.js
│   │   ├── structure.js
│   │   ├── dependencies.js
│   │   └── large-files.js
│   ├── reporters/
│   │   └── terminal.js
│   ├── utils/
│   ├── cli.js
│   └── index.js
├── test/
├── package.json
├── README.md
└── LICENSE
```

### Testing

Uses Node.js's built-in `node:test` runner.

```bash
# Run all tests
npm test

# Run a specific test
node --test test/structure.test.js
```

## Contributing

Contributions, bug reports, and suggestions are welcome.

1. Fork the repository.
2. Create a branch for your changes.
3. Make your changes and add or update tests.
4. Run `npm test`.
5. Submit a pull request.

Keep contributions focused and consistent with the existing architecture. DevSift is intentionally local and minimal; avoid adding network services, AI features, or automatic dependency removal.

## License

Released under the [MIT License](LICENSE).

---

<div align="center">

**Made by [Munna-Scriptz](https://github.com/Munna-Scriptz)**

[⭐ Give DevSift a star on GitHub](https://github.com/Munna-Scriptz/DevSift)

Found it useful? A star helps the project reach more developers.

</div>

