import chalk from 'chalk';
import { formatSize } from '../utils/format-size.js';

const TAGLINE = 'Understand your codebase. Find what matters.';
const MAX_TREE_LINES = 40;
const MAX_STACK_ENTRIES = 12;
const MAX_DISTRIBUTION_ENTRIES = 12;

function getWidth() {
  const columns = Number(process.stdout.columns) || 80;
  return Math.max(40, Math.min(columns, 90));
}

function truncateStart(text, max) {
  const value = String(text);
  if (value.length <= max) return value;
  return `…${value.slice(-(max - 1))}`;
}

function truncateEnd(text, max) {
  const value = String(text);
  if (value.length <= max) return value;
  return `${value.slice(0, Math.max(0, max - 1))}…`;
}

function heading(title, width) {
  const ruleLength = Math.max(10, Math.min(37, width - 2));
  return `\n${chalk.bold(title)}\n${chalk.dim('─'.repeat(ruleLength))}`;
}

function rows(pairs, width) {
  const labelWidth = Math.min(20, Math.max(...pairs.map(([label]) => label.length), 0));
  const valueWidth = Math.max(12, width - labelWidth - 6);
  return pairs.map(
    ([label, value]) =>
      `  ${chalk.dim(String(label).padEnd(labelWidth))}  ${truncateEnd(value ?? 'Unknown', valueWidth)}`,
  );
}

function formatKeyValue(title, pairs, width) {
  return [heading(title, width), ...rows(pairs, width)].join('\n');
}

/**
 * Builds the complete terminal report string.
 */
export function formatReport(results) {
  const width = getWidth();
  const { project, structure, dependencies, largeFiles, errors = [] } = results;
  const lines = [];

  lines.push(`  ${chalk.bold('DevSift')}`);
  lines.push(`  ${chalk.dim(TAGLINE)}`);

  lines.push(
    formatKeyValue(
      'PROJECT OVERVIEW',
      [
        ['Name', project?.name],
        ['Description', project?.description],
        ['Type', project?.type],
        ['Framework', project?.framework],
        ['Package', project?.packageManager],
        ['Languages', project?.languages?.join(', ')],
        ['Files', structure?.totalFiles],
        ['Folders', structure?.totalFolders],
      ],
      width,
    ),
  );

  const stack = project?.stack ?? [];
  if (stack.length > 0) {
    lines.push(
      formatKeyValue(
        'TECHNOLOGY STACK',
        stack.slice(0, MAX_STACK_ENTRIES).map((entry) => [entry.name, entry.version]),
        width,
      ),
    );
  } else {
    lines.push(heading('TECHNOLOGY STACK', width));
    lines.push(`  ${chalk.dim('No known technologies detected.')}`);
  }

  if (dependencies?.hasPackageJson) {
    lines.push(
      formatKeyValue(
        'DEPENDENCIES',
        [
          ['Production', dependencies.productionCount],
          ['Development', dependencies.developmentCount],
          ['Total', dependencies.total],
          ['Potentially unused', dependencies.unused.length],
        ],
        width,
      ),
    );
  } else {
    lines.push(heading('DEPENDENCIES', width));
    lines.push(`  ${chalk.dim('No package.json found.')}`);
  }

  lines.push(heading('POTENTIALLY UNUSED', width));
  if (dependencies?.unused?.length > 0) {
    for (const item of dependencies.unused) {
      const suffix = item.scope === 'development' ? chalk.dim(' (dev)') : '';
      lines.push(`  ${chalk.yellow(item.name)}${suffix}`);
    }
    lines.push(`  ${chalk.dim('Static check only — verify before removing.')}`);
  } else if (dependencies?.hasPackageJson) {
    lines.push(`  ${chalk.dim('None detected.')}`);
  } else {
    lines.push(`  ${chalk.dim('Not available without package.json.')}`);
  }

  lines.push(heading('LARGEST FILES', width));
  if (largeFiles?.length > 0) {
    const pathWidth = Math.max(16, width - 14);
    for (const file of largeFiles) {
      lines.push(
        `  ${truncateStart(file.relativePath, pathWidth).padEnd(pathWidth)}  ${formatSize(file.size)}`,
      );
    }
  } else {
    lines.push(`  ${chalk.dim('No files found.')}`);
  }

  lines.push(heading('FILE DISTRIBUTION', width));
  const extensions = Object.entries(structure?.extensionCounts ?? {}).sort(
    ([extA, countA], [extB, countB]) => countB - countA || extA.localeCompare(extB),
  );
  if (extensions.length > 0) {
    for (const [ext, count] of extensions.slice(0, MAX_DISTRIBUTION_ENTRIES)) {
      lines.push(`  ${chalk.dim(ext.padEnd(18))}  ${count}`);
    }
  } else {
    lines.push(`  ${chalk.dim('No files found.')}`);
  }

  lines.push(heading('PROJECT STRUCTURE', width));
  if (structure?.importantDirectories?.length > 0) {
    lines.push(`  ${chalk.dim('Key directories')}  ${structure.importantDirectories.join(', ')}`);
    lines.push('');
  }
  const tree = structure?.tree ?? [];
  for (const line of tree.slice(0, MAX_TREE_LINES)) {
    lines.push(`  ${truncateStart(line, width - 2)}`);
  }
  if (tree.length > MAX_TREE_LINES) {
    lines.push(`  ${chalk.dim(`… ${tree.length - MAX_TREE_LINES} more entries not shown`)}`);
  }

  if (errors.length > 0) {
    lines.push('');
    for (const message of errors) {
      lines.push(`  ${chalk.yellow('!')} ${chalk.dim(message)}`);
    }
  }

  lines.push('');
  if (errors.length > 0) {
    lines.push(`  ${chalk.yellow('⚠ Analysis completed with warnings.')}`);
  } else {
    lines.push(`  ${chalk.green('✓ Analysis completed successfully.')}`);
  }

  return `${lines.join('\n')}\n`;
}

export function renderReport(results, out = process.stdout) {
  out.write(formatReport(results));
}
