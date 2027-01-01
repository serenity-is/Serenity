#!/usr/bin/env node
import * as fs from 'node:fs';
import * as path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';

import { generate, writeDocs, writeSourceCommit } from './index';

const USAGE = `Usage: tsdocgen [entry] --out <folder> [options]

Generate Markdown API docs for the exports of a TypeScript package.

Options:
  -o, --out                   The output folder, whose other Markdown files are removed
      --project               Path of the tsconfig.json file (default: the nearest one to the entry)
      --name                  Name of the package (default: from package.json)
      --source-link-template  URL of a source file, with {path} for its path in the repository
  -v, --verbose               Show the links in the comments that can't be resolved
  -h, --help                  Show this help

The default of the entry is src/index.ts.`;

function run(): number {
	const { values, positionals } = parseArgs({
		allowPositionals: true,
		options: {
			'out': { type: 'string', short: 'o' },
			'project': { type: 'string' },
			'name': { type: 'string' },
			'source-link-template': { type: 'string' },
			'verbose': { type: 'boolean', short: 'v' },
			'help': { type: 'boolean', short: 'h' },
		},
	});
	if (values.help) {
		console.log(USAGE);
		return 0;
	}
	if (!values.out) {
		throw new Error('The --out option is required');
	}
	if (positionals.length > 1) {
		throw new Error('Only one entry file is supported');
	}
	const entry = positionals[0] ?? 'src/index.ts';
	if (!fs.existsSync(entry)) {
		throw new Error(`The entry file "${entry}" does not exist`);
	}

	const started = performance.now();
	const warnings: string[] = [];
	const pages = generate({
		entry, project: values.project, name: values.name, sourceLinkTemplate: values['source-link-template'],
		onWarning: (message) => warnings.push(message),
	});
	const { written, removed } = writeDocs(pages, path.resolve(values.out));
	if (values['source-link-template']) {
		writeSourceCommit(path.resolve(values.out), path.dirname(path.resolve(entry)));
	}
	if (values.verbose) {
		warnings.forEach((x) => console.warn(x));
	}
	console.log(`${pages.size} pages, ${written} written, ${removed} removed in ${((performance.now() - started) / 1000).toFixed(1)} s` +
		(warnings.length ? `, ${warnings.length} links not found${values.verbose ? '' : ' (use --verbose to list them)'}` : ''));
	return 0;
}

try {
	process.exitCode = run();
} catch (error) {
	console.error(`tsdocgen: ${error instanceof Error ? error.message : String(error)}`);
	process.exitCode = 1;
}
