import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

import { API, type RawCompilerOptions } from 'typescript/sync';

import { generateDocs } from './generator';

export { generateDocs, type GenerateOptions } from './generator';

export interface TsDocGenOptions {
	/** The entry file of the package, whose exports are documented. */
	entry: string;
	/** The tsconfig.json file, the nearest one to the entry by default. */
	project?: string;
	/** The name of the package, which is read from the nearest package.json by default. */
	name?: string;
	/** The URL of a source file, with `{path}` for its path in the repository. */
	sourceLinkTemplate?: string;
	onWarning?: (message: string) => void;
}

/** Finds a file in the folder, or in the nearest folder above it. */
export function findUp(folder: string, name: string): string | undefined {
	for (let current = path.resolve(folder); ; current = path.dirname(current)) {
		const file = path.join(current, name);
		if (fs.existsSync(file)) {
			return file;
		}
		if (path.dirname(current) === current) {
			return undefined;
		}
	}
}

/**
 * Generates the Markdown docs of a package.
 * @returns The content of the pages by their path in the output folder.
 */
export function generate(options: TsDocGenOptions): Map<string, string> {
	const entry = path.resolve(options.entry);
	const project = options.project ? path.resolve(options.project) : findUp(path.dirname(entry), 'tsconfig.json');
	if (!project) {
		throw new Error(`Cannot find a tsconfig.json for "${entry}"`);
	}
	const packageFile = findUp(path.dirname(entry), 'package.json');
	const baseDir = packageFile ? path.dirname(packageFile) : path.dirname(project);
	const name = options.name ?? (packageFile && (JSON.parse(fs.readFileSync(packageFile, 'utf8')) as { name?: string }).name);
	if (!name) {
		throw new Error('The package has no name, use the --name option');
	}

	let getSourceUrl: ((fileName: string) => string) | undefined;
	if (options.sourceLinkTemplate) {
		const root = execFileSync('git', ['-C', baseDir, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
		getSourceUrl = (fileName) => options.sourceLinkTemplate!.replace('{path}', path.relative(root, fileName).replaceAll('\\', '/'));
	}

	const api = new API({});
	try {
		const parsed = api.parseConfigFile(project);
		const compilerOptions: RawCompilerOptions = { ...parsed.options as RawCompilerOptions, noEmit: true };
		delete compilerOptions.composite;
		delete compilerOptions.incremental;
		delete compilerOptions.tsBuildInfoFile;
		const program = api.createProgram([entry], compilerOptions);
		return generateDocs(program, entry, { name, baseDir, getSourceUrl, onWarning: options.onWarning });
	} finally {
		api.close();
	}
}

/**
 * Writes the commit that the docs are generated from to source-commits.json at the root of the docs repository.
 * The links in the docs point to the master branch, so that they don't change with every release, and the docs
 * site replaces the branch with this commit. Does nothing when the output is not in the docs repository. The
 * .NET API docs generator writes the same file.
 * @param outDir The output folder of the docs.
 * @param sourceDir A folder in the repository of the source.
 */
export function writeSourceCommit(outDir: string, sourceDir: string): void {
	const summary = findUp(outDir, 'SUMMARY.md');
	if (!summary) {
		return;
	}
	const file = path.join(path.dirname(summary), 'source-commits.json');
	const commits = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, string> : {};
	commits['serenity-is/Serenity'] = execFileSync('git', ['-C', sourceDir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
	fs.writeFileSync(file, JSON.stringify(commits, null, 2) + '\n');
}

/**
 * Writes the pages to the output folder, and removes the Markdown files in it that are not one of them. Only the
 * files that change are written.
 * @returns The number of the files that are written and removed.
 */
export function writeDocs(pages: ReadonlyMap<string, string>, outDir: string): { written: number; removed: number } {
	// names that differ only by case are the same file on Windows
	const names = new Map<string, string>();
	for (const page of pages.keys()) {
		const existing = names.get(page.toLowerCase());
		if (existing) {
			throw new Error(`The pages ${existing} and ${page} differ only by case`);
		}
		names.set(page.toLowerCase(), page);
	}

	let removed = 0;
	const existing = fs.existsSync(outDir) ? fs.readdirSync(outDir, { recursive: true, encoding: 'utf8' }) : [];
	for (const file of existing.filter((x) => x.endsWith('.md'))) {
		if (!pages.has(file.replaceAll('\\', '/'))) {
			fs.rmSync(path.join(outDir, file));
			removed++;
		}
	}

	let written = 0;
	for (const [page, content] of pages) {
		const file = path.join(outDir, page);
		if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== content) {
			fs.mkdirSync(path.dirname(file), { recursive: true });
			fs.writeFileSync(file, content);
			written++;
		}
	}
	return { written, removed };
}
