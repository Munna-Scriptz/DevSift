#!/usr/bin/env node
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import { analyze, validateDirectory } from './index.js';
import { renderReport } from './reporters/terminal.js';

const { version } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
);

const program = new Command();

program
  .name('devsift')
  .description('Understand your codebase. Find what matters.')
  .version(version)
  .argument('[path]', 'directory to analyze (default: current directory)')
  .action(async (targetPath) => {
    const target = targetPath ? path.resolve(targetPath) : process.cwd();
    const label = targetPath || '.';
    const interactive = Boolean(process.stderr.isTTY && process.stdout.isTTY);
    const spinner = interactive ? ora(`Analyzing ${label} ...`).start() : null;

    try {
      const root = await validateDirectory(target);
      const results = await analyze(root);
      spinner?.stop();
      renderReport(results);
    } catch (error) {
      spinner?.stop();
      console.error(chalk.red(`Error: ${error.message}`));
      process.exitCode = 1;
    }
  });

await program.parseAsync(process.argv);
