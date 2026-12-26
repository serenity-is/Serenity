import {
	SymbolFlags,
	type Program,
	type Symbol,
} from 'typescript/sync';
import * as ast from 'typescript/ast';

import type { BundleStageOptions } from './types';

const NODE_MODULES_RE = /[\\/]node_modules[\\/]/;

const VALUABLE_KINDS = new Set<ast.SyntaxKind>([
	ast.SyntaxKind.ClassDeclaration,
	ast.SyntaxKind.FunctionDeclaration,
	ast.SyntaxKind.VariableStatement,
	ast.SyntaxKind.EnumDeclaration,
	ast.SyntaxKind.ModuleDeclaration,
]);

/** A name that the bundle imports from a module that is not a part of it. */
const isTypeOnlyClause = (node: ast.Node): boolean => ast.isImportClause(node) && node.phaseModifier === ast.SyntaxKind.TypeKeyword;

interface ImportRecord {
	kind: 'named' | 'default' | 'namespace' | 'equals';
	specifier: string;
	/** The name in the module, for named imports. */
	name: string;
	/** The name that the file importing it uses. */
	localName: string;
	/** The name in the bundle. */
	finalName: string;
}

/** The declarations of one symbol, which have the same name in the bundle. */
interface NameGroup {
	originalName: string;
	finalName: string;
	statements: ast.Node[];
	/** The names the entry exports it with. */
	exportedNames: Set<string>;
}

/** What an exported or referenced name stands for. */
type Target =
	| { kind: 'import'; record: ImportRecord }
	| { kind: 'local'; symbol: Symbol }
	| { kind: 'module'; record: NamespaceRecord };

/** A module of the bundle that is used as a whole, e.g. `export * as ns from './mod'`. */
interface NamespaceRecord {
	preferredName: string;
	finalName: string;
	members: Array<{ name: string; target: Target }>;
}

/** A part of a statement whose text depends on the names in the bundle. */
interface Reference {
	node: ast.Node;
	target: Target;
	/** Replaces the part from here, when it is not the node itself. */
	start?: number;
	/** Written before the name. */
	prefix?: string;
	/** Written after the name. */
	suffix?: string;
	/** Whether the target must have a name, which e.g. a member of a namespace doesn't. */
	required: boolean;
}

export interface BundleInput {
	program: Program;
	entryPath: string;
	options: BundleStageOptions;
}

export function bundle(input: BundleInput): string {
	// Per-phase timings, for when the bundle stage looks slow:
	//   DTSBUNDLER_TIMINGS=1 dtsbundler --verbose
	const timings = process.env.DTSBUNDLER_TIMINGS !== undefined;
	let phaseStarted = performance.now();
	let checkerCalls = 0;
	const lap = (label: string): void => {
		if (!timings) {
			return;
		}
		const now = performance.now();
		console.error(`[timing] ${label.padEnd(22)} ${(now - phaseStarted).toFixed(1).padStart(7)} ms  (checker calls so far: ${checkerCalls})`);
		phaseStarted = now;
	};

	const { program, entryPath, options } = input;
	const project = program.getProject();
	const checker = project.checker;

	const entrySourceFile = program.getSourceFile(entryPath);
	if (!entrySourceFile) {
		throw new Error(`Cannot find entry source file ${entryPath}`);
	}

	const classify = (file: { fileName: string }): 'global' | 'imported' | 'inlined' => {
		const sf = file as ast.SourceFile;
		if (program.isSourceFileDefaultLibrary(sf)) {
			return 'global';
		}
		if (NODE_MODULES_RE.test(file.fileName)) {
			// node_modules files may also be inlined via `externalInlines`
			const specifier = moduleSpecifierByPath.get(file.fileName);
			if (specifier !== undefined && options.externalInlines.includes(specifier)) {
				return 'inlined';
			}
			// the other files of the package
			const inPackage = file.fileName.replaceAll('\\', '/').split('/node_modules/').pop()!;
			if (options.externalInlines.some((name) => inPackage.startsWith(`${name}/`))) {
				return 'inlined';
			}
			return 'imported';
		}
		return 'inlined';
	};

	// ---- helpers -------------------------------------------------------------
	const isPlumbingStatement = (stmt: ast.Node): boolean => {
		if (ast.isImportDeclaration(stmt) || ast.isImportEqualsDeclaration(stmt) || ast.isExportAssignment(stmt)) {
			return true;
		}
		if (ast.isExportDeclaration(stmt) || ast.isNamespaceExportDeclaration(stmt)) {
			return true;
		}
		return false;
	};

	const resolveAlias = (sym: Symbol): Symbol => {
		if (sym.flags & SymbolFlags.Alias) {
			const target = checker.getAliasedSymbol(sym);
			if (target && !checker.isUnknownSymbol(target)) {
				return target;
			}
		}
		return sym;
	};

	/** Stops with an error that tells where the unsupported code is. */
	const fail = (node: ast.Node, problem: string): never => {
		const sourceFile = node.getSourceFile();
		const start = node.getStart(sourceFile);
		const line = sourceFile.text.slice(0, start).split('\n').length;
		let statement: ast.Node = node;
		while (statement.parent && !ast.isSourceFile(statement.parent)) {
			statement = statement.parent;
		}
		const code = sourceFile.text.slice(statement.getStart(sourceFile), statement.getEnd()).split('\n')[0].trim();
		throw new Error(`${problem}\n  in ${sourceFile.fileName} (line ${line}): ${code}`);
	};

	// `declare module "./x" { ... }` augments a sibling file. Such a block has no meaning
	// after bundling, so its statements are promoted to top-level (see includeStatement).
	const isRelativeDeclareModule = (node: ast.Node): boolean => {
		return ast.isModuleDeclaration(node)
			&& ast.isStringLiteral(node.name)
			&& (node.name.text.startsWith('./') || node.name.text.startsWith('../'));
	};

	/** The statement that gets emitted for a declaration (used as its identity everywhere). */
	const getTopLevelStatement = (node: ast.Node): ast.Node | null => {
		let n: ast.Node = node;
		while (n.parent && !ast.isSourceFile(n.parent)) {
			// a statement inside a promoted relative `declare module` is emitted on its own,
			// so it - not the module declaration - is the top-level statement
			if (ast.isModuleBlock(n.parent) && isRelativeDeclareModule(n.parent.parent)) {
				return isNodeStatement(n) && !isPlumbingStatement(n) ? n : null;
			}
			n = n.parent;
			// other namespaces/declare module blocks are not inlined yet
			if (ast.isModuleDeclaration(n) && !ast.isSourceFile(n.parent)) {
				return null;
			}
		}
		if (!ast.isSourceFile(n.parent) || !isNodeStatement(n) || isPlumbingStatement(n)) {
			return null;
		}
		return n;
	};

	const isNodeStatement = (node: ast.Node): boolean => {
		return ast.isVariableStatement(node)
			|| ast.isFunctionDeclaration(node)
			|| ast.isClassDeclaration(node)
			|| ast.isInterfaceDeclaration(node)
			|| ast.isTypeAliasDeclaration(node)
			|| ast.isEnumDeclaration(node)
			|| ast.isModuleDeclaration(node)
			|| ast.isImportDeclaration(node)
			|| ast.isImportEqualsDeclaration(node)
			|| ast.isExportDeclaration(node)
			|| ast.isExportAssignment(node)
			|| ast.isNamespaceExportDeclaration(node);
	};

	/** The nodes with the names that a top-level statement declares. */
	const getNameNodes = (statement: ast.Node): ast.Identifier[] => {
		const result: ast.Identifier[] = [];
		const addName = (name: ast.Node | undefined): void => {
			if (name === undefined) {
				return;
			}
			if (ast.isIdentifier(name)) {
				result.push(name);
			} else if (ast.isObjectBindingPattern(name) || ast.isArrayBindingPattern(name)) {
				for (const element of name.elements) {
					addName((element as { name?: ast.Node }).name);
				}
			}
		};
		if (ast.isVariableStatement(statement)) {
			statement.declarationList.declarations.forEach((declaration) => addName(declaration.name));
		} else if (!isGlobalAugmentation(statement)) {
			addName((statement as { name?: ast.Node }).name);
		}
		return result;
	};

	const isGlobalAugmentation = (node: ast.Node): boolean =>
		ast.isModuleDeclaration(node) && ast.isIdentifier(node.name) && node.name.text === 'global';

	/** Whether it is the class or function of an `export default` that has no name. */
	const isAnonymous = (statement: ast.Node): boolean =>
		(ast.isClassDeclaration(statement) || ast.isFunctionDeclaration(statement)) && statement.name === undefined;

	const symbolSourceFile = (symbol: Symbol): ast.SourceFile | undefined => {
		if (symbol.declarations.length === 0) {
			return undefined;
		}
		const node = symbol.declarations[0].resolve(project);
		return node ? node.getSourceFile() : undefined;
	};

	const symbolCache = new Map<ast.Node, Symbol | undefined>();
	const symbolAt = (node: ast.Node): Symbol | undefined => {
		if (!symbolCache.has(node)) {
			checkerCalls++;
			symbolCache.set(node, checker.getSymbolAtLocation(node) ?? undefined);
		}
		return symbolCache.get(node);
	};

	// ---- module specifier lookup per inlined file -----------------------------
	const moduleSpecifierByPath = new Map<string, string>();
	const importedSpecifiers = new Set<string>();
	for (const file of program.getSourceFileNames()) {
		const sf = program.getSourceFile(file);
		if (!sf) {
			continue;
		}
		if (program.isSourceFileDefaultLibrary(sf) || NODE_MODULES_RE.test(sf.fileName)) {
			continue;
		}
		for (const st of sf.statements) {
			if (!ast.isImportDeclaration(st) && !ast.isExportDeclaration(st)) {
				continue;
			}
			if (!st.moduleSpecifier) {
				continue;
			}
			importedSpecifiers.add((st.moduleSpecifier as { text?: string }).text ?? '');
			const sym = checker.getSymbolAtLocation(st.moduleSpecifier);
			if (!sym || sym.declarations.length === 0) {
				continue;
			}
			const target = sym.declarations[0].resolve(project);
			if (!target) {
				continue;
			}
			const targetFile = target.getSourceFile();
			if (targetFile !== sf) {
				moduleSpecifierByPath.set(targetFile.fileName, (st.moduleSpecifier as { text?: string }).text ?? st.moduleSpecifier.getText());
			}
		}
	}

	// ---- collection ------------------------------------------------------------
	const entrySymbol = checker.getSymbolAtLocation(entrySourceFile);
	if (!entrySymbol) {
		throw new Error(`No module symbol for ${entryPath}`);
	}
	const entryExports = checker.getExportsOfModule(entrySymbol);

	const includedSymbols = new Set<Symbol>();
	const includedStatements = new Set<ast.Node>();
	const statements: ast.Node[] = [];
	const references = new Map<ast.Node, Reference[]>();
	/** Names of the globals that the bundle uses, which none of its own declarations can have. */
	const globalNames = new Set<string>();
	const queue: Symbol[] = [];

	// ---- modules ---------------------------------------------------------------
	/** The source file of the module when it becomes a part of the bundle, `undefined` when it is imported. */
	const getInlinedModule = (specifier: ast.Node): Symbol | undefined => {
		const symbol = symbolAt(specifier);
		const file = symbol?.declarations.map((x) => x.resolve(project)).find((x) => x !== undefined && ast.isSourceFile(x));
		// no file for the modules that are declared with `declare module "name"`, or that are not installed
		return file && classify(file as ast.SourceFile) === 'inlined' ? symbol : undefined;
	};

	const isInlinedModuleSymbol = (symbol: Symbol): boolean => {
		const node = symbol.declarations[0]?.resolve(project);
		return node !== undefined && ast.isSourceFile(node) && classify(node) === 'inlined';
	};

	const textOf = (node: ast.Node): string => (node as { text?: string }).text ?? node.getText();

	const importRecords: ImportRecord[] = [];
	const importsByTarget = new Map<Symbol, ImportRecord>();

	const addImport = (kind: ImportRecord['kind'], specifier: string, name: string, localName: string, symbol?: Symbol): ImportRecord => {
		const target = symbol && kind !== 'namespace' && kind !== 'equals' ? resolveAlias(symbol) : undefined;
		let record = target && importsByTarget.get(target);
		record ??= importRecords.find((x) => x.kind === kind && x.specifier === specifier && x.name === name);
		if (!record) {
			record = { kind, specifier, name, localName, finalName: '' };
			importRecords.push(record);
		}
		if (target && !checker.isUnknownSymbol(target) && !(target.flags & SymbolFlags.Alias)) {
			importsByTarget.set(target, record);
		}
		return record;
	};

	/** The specifiers of the external modules that a module exports everything of, directly or via its other files. */
	const getExternalStars = (module: Symbol, visited = new Set<Symbol>()): Array<{ specifier: ast.Node; typeOnly: boolean }> => {
		if (visited.has(module)) {
			return [];
		}
		visited.add(module);
		const file = module.declarations.map((x) => x.resolve(project)).find((x) => x !== undefined && ast.isSourceFile(x));
		return ((file as ast.SourceFile | undefined)?.statements ?? []).flatMap((statement) => {
			if (!ast.isExportDeclaration(statement) || statement.exportClause || !statement.moduleSpecifier) {
				return [];
			}
			const inlined = getInlinedModule(statement.moduleSpecifier);
			if (!inlined) {
				return [{ specifier: statement.moduleSpecifier, typeOnly: statement.isTypeOnly }];
			}
			return getExternalStars(inlined, visited).map((x) => ({ ...x, typeOnly: x.typeOnly || statement.isTypeOnly }));
		});
	};

	/** The import that a name of an inlined file comes from, `undefined` when the declaration is a part of the bundle. */
	const findImport = (symbol: Symbol): ImportRecord | undefined => {
		const visited = new Set<Symbol>();
		let localName: string | undefined;
		let module: { symbol: Symbol; name: string } | undefined;
		let current: Symbol | undefined = symbol;
		while (current && current.flags & SymbolFlags.Alias && !visited.has(current)) {
			visited.add(current);
			for (const declaration of current.declarations) {
				const node = declaration.resolve(project);
				if (!node || classify(node.getSourceFile()) !== 'inlined') {
					continue;
				}
				let kind: ImportRecord['kind'] = 'named';
				let name = '';
				let from: ast.Node | undefined;
				if (ast.isImportSpecifier(node)) {
					name = textOf(node.propertyName ?? node.name);
					from = (node.parent.parent.parent as ast.ImportDeclaration).moduleSpecifier;
				} else if (ast.isExportSpecifier(node)) {
					name = textOf(node.propertyName ?? node.name);
					from = (node.parent.parent as ast.ExportDeclaration).moduleSpecifier;
				} else if (ast.isImportClause(node)) {
					name = 'default';
					from = (node.parent as ast.ImportDeclaration).moduleSpecifier;
				} else if (ast.isNamespaceImport(node)) {
					kind = 'namespace';
					from = (node.parent.parent as ast.ImportDeclaration).moduleSpecifier;
				} else if (ast.isNamespaceExport(node)) {
					kind = 'namespace';
					from = (node.parent as ast.ExportDeclaration).moduleSpecifier;
				} else if (ast.isImportEqualsDeclaration(node) && ast.isExternalModuleReference(node.moduleReference)) {
					kind = 'equals';
					from = node.moduleReference.expression;
				}
				const ownName = (node as { name?: ast.Node }).name;
				if (ownName && ast.isIdentifier(ownName) && ownName.text !== 'default') {
					localName ??= ownName.text;
				}
				if (!from) {
					continue;
				}
				const inlined = getInlinedModule(from);
				if (!inlined) {
					if (name === 'default') {
						kind = 'default';
					}
					return addImport(kind, textOf(from), name, localName ?? (name === 'default' ? '_default' : name), symbol);
				}
				module = { symbol: inlined, name };
			}
			current = checker.getImmediateAliasedSymbol(current) ?? undefined;
		}

		return module?.name && current ? findStarImport(module.symbol, module.name, current, localName) : undefined;
	};

	/** The import for a name that a file of the bundle has from an `export * from "external"`. */
	const findStarImport = (module: Symbol, name: string, symbol: Symbol, localName = name): ImportRecord | undefined => {
		const file = symbolSourceFile(symbol);
		if (!file || classify(file) === 'inlined') {
			return undefined;
		}
		const star = getExternalStars(module).find(({ specifier }) => {
			const external = symbolAt(specifier);
			return external && checker.getExportsOfModule(external).some((x) => x.name === name);
		});
		return star && addImport('named', textOf(star.specifier), name, localName, symbol);
	};

	// ---- modules that are used as a whole --------------------------------------
	const namespaceRecords = new Map<Symbol, NamespaceRecord>();

	const hasExportEquals = (file: ast.SourceFile): boolean =>
		file.statements.some((x) => ast.isExportAssignment(x) && x.isExportEquals);

	const getNamespace = (module: Symbol, preferredName: string, node: ast.Node): NamespaceRecord => {
		let record = namespaceRecords.get(module);
		if (record) {
			return record;
		}
		record = { preferredName, finalName: '', members: [] };
		namespaceRecords.set(module, record);
		const file = module.declarations.map((x) => x.resolve(project)).find((x) => x !== undefined && ast.isSourceFile(x)) as ast.SourceFile;
		if (file.fileName.endsWith('.json')) {
			fail(node, 'A JSON file can\'t be included in the bundle.');
		}
		if (hasExportEquals(file)) {
			fail(node, 'A module with `export =` can\'t be used as a namespace.');
		}
		if (getExternalStars(module).length) {
			fail(node, 'A module that has an `export * from` of an external package can\'t be used as a namespace.');
		}
		for (const member of checker.getExportsOfModule(module)) {
			record.members.push({ name: member.name, target: getTarget(member, node) });
		}
		return record;
	};

	/** What a name of an inlined file stands for, adding it to the bundle. */
	const getTarget = (symbol: Symbol, node: ast.Node): Target => {
		if (symbol.flags & SymbolFlags.Alias) {
			let record = aliasTargets.get(symbol);
			if (record === undefined) {
				record = findImport(symbol) ?? null;
				aliasTargets.set(symbol, record);
			}
			if (record) {
				return { kind: 'import', record };
			}
		}
		const resolved = resolveAlias(symbol);
		if (isInlinedModuleSymbol(resolved)) {
			const name = symbol.name === 'default' || !(symbol.flags & SymbolFlags.Alias) ? 'ns' : symbol.name;
			return { kind: 'module', record: getNamespace(resolved, name, node) };
		}
		queue.push(resolved);
		return { kind: 'local', symbol: resolved };
	};
	const aliasTargets = new Map<Symbol, ImportRecord | null>();

	const includeSymbol = (symbol: Symbol): void => {
		if (includedSymbols.has(symbol)) {
			return;
		}
		includedSymbols.add(symbol);
		for (const declHandle of symbol.declarations) {
			const node = declHandle.resolve(project);
			if (!node || classify(node.getSourceFile()) !== 'inlined') {
				continue;
			}
			const stmt = getTopLevelStatement(node);
			if (stmt) {
				includeStatement(stmt);
			}
		}
	};

	/** `isDeclarationName` narrows to `never` for an `Identifier`, so ask through a boolean. */
	const isDeclarationName = (node: ast.Node): boolean => ast.isDeclarationName(node);

	const isReferenceIdentifier = (node: ast.Node): boolean => {
		if (!ast.isIdentifier(node)) {
			return false;
		}
		const p = node.parent;
		if (!p) {
			return true;
		}
		// the node is the name slot of its parent declaration (interface, member, parameter,
		// type parameter, enum member, ...); asking the checker would only return the symbol
		// being declared. Note `ast.isDeclarationName` alone is not enough: it is also true for
		// identifiers inside computed names (`[sym]: T`) and type queries (`typeof ns`), which
		// are real references.
		if ((p as { name?: ast.Node }).name === node && isDeclarationName(node)) {
			return false;
		}
		// the right hand side of `a.b` / `A.B` is a member, never a declaration to inline
		if (ast.isPropertyAccessExpression(p) && p.name === node) return false;
		if (ast.isQualifiedName(p) && p.right === node) return false;
		if (ast.isNamedTupleMember(p) && p.name === node) return false;
		if (ast.isBindingElement(p) && p.propertyName === node) return false;
		if (ast.isImportSpecifier(p) && p.propertyName === node) return false;
		if (ast.isExportSpecifier(p) && p.propertyName === node) return false;
		return true;
	};

	const scanReferences = (statement: ast.Node): void => {
		const result: Reference[] = [];
		references.set(statement, result);

		// names inside a `declare module "pkg" { ... }` augmentation are looked up in that module first,
		// so the ones that the file imports from the same module don't need an import in the bundle
		const augmented = ast.isModuleDeclaration(statement) && ast.isStringLiteral(statement.name) ? statement.name.text : undefined;

		const isGlobalSymbol = (symbol: Symbol): boolean => {
			const node = symbol.declarations[0]?.resolve(project);
			if (!node || classify(node.getSourceFile()) !== 'inlined') {
				return true;
			}
			for (let n: ast.Node = node; n.parent; n = n.parent) {
				if (isGlobalAugmentation(n)) {
					return true;
				}
			}
			return false;
		};

		/** `module` is the file of the bundle that the name is looked up in, instead of the scope of the node. */
		const visitName = (node: ast.Identifier, module?: Symbol, position?: Pick<Reference, 'start' | 'prefix' | 'suffix'>): void => {
			const symbol = symbolAt(node);
			if (!symbol || checker.isUnknownSymbol(symbol)) {
				globalNames.add(node.text);
				return;
			}
			const isAlias = (symbol.flags & SymbolFlags.Alias) !== 0;
			const star = module && !isAlias ? findStarImport(module, node.text, symbol) : undefined;
			if (star) {
				result.push({ node, target: { kind: 'import', record: star }, required: true, ...position });
				return;
			}
			if (!isAlias && isGlobalSymbol(symbol)) {
				if (augmented === undefined) {
					globalNames.add(node.text);
				}
				return;
			}
			if (isAlias && augmented !== undefined && isImportOf(symbol, augmented, node.text)) {
				return;
			}
			if (isAlias && checker.isUnknownSymbol(checker.getAliasedSymbol(symbol)) && !findImport(symbol)) {
				fail(node, `Can't find what "${node.text}" stands for.`);
			}
			result.push({ node, target: getTarget(symbol, node), required: isAlias, ...position });
		};

		const visitImportType = (node: ast.ImportTypeNode): void => {
			const argument = ast.isLiteralTypeNode(node.argument) ? node.argument.literal : node.argument;
			const module = getInlinedModule(argument);
			const start = node.getStart(node.getSourceFile());
			const prefix = node.isTypeOf ? 'typeof ' : '';
			let first: ast.Node | undefined = node.qualifier;
			while (first && ast.isQualifiedName(first)) {
				first = first.left;
			}

			if (module) {
				if (first) {
					visitName(first as ast.Identifier, module, { start, prefix });
				} else {
					const name = textOf(argument).replace(/^.*\//, '').replace(/\.\w+$/, '').replace(/\W+/g, '_').replace(/^(?=\d|$)/, '_');
					const target: Target = { kind: 'module', record: getNamespace(module, name, node) };
					result.push({ node, target, start, prefix, required: true });
				}
			} else if (first && textOf(first) !== 'default' && importedSpecifiers.has(textOf(argument))) {
				// the package is imported anyway, so the specifier would only repeat it
				const symbol = symbolAt(first);
				if (symbol && !checker.isUnknownSymbol(symbol)) {
					const name = textOf(first);
					const record = addImport('named', textOf(argument), name, name, symbol);
					result.push({ node: first, target: { kind: 'import', record }, start, prefix, required: true });
				}
			}
			node.typeArguments?.forEach(visit);
		};

		const visit = (node: ast.Node): void => {
			if (ast.isImportTypeNode(node)) {
				visitImportType(node);
				return;
			}

			// `ns.Name` where `ns` is another file of the bundle: only `Name` is needed
			const [left, right] = ast.isQualifiedName(node) ? [node.left, node.right]
				: ast.isPropertyAccessExpression(node) ? [node.expression, node.name] : [];
			if (left && right && ast.isIdentifier(left) && ast.isIdentifier(right)) {
				const symbol = symbolAt(left);
				const module = symbol && symbol.flags & SymbolFlags.Alias ? resolveAlias(symbol) : undefined;
				if (module && isInlinedModuleSymbol(module)) {
					visitName(right, module, { start: node.getStart(node.getSourceFile()) });
					return;
				}
			}

			// `export { a as b }` in a namespace
			if (ast.isExportSpecifier(node)) {
				const name = node.propertyName ?? node.name;
				const symbol = symbolAt(name);
				if (symbol && ast.isIdentifier(name)) {
					const target = getTarget(symbol, node);
					result.push({ node: name, target, required: false, suffix: node.propertyName ? undefined : ` as ${name.text}` });
				}
				return;
			}

			if (isReferenceIdentifier(node)) {
				visitName(node as ast.Identifier);
			}
			node.forEachChild(visit);
		};
		visit(statement);
	};

	/** Whether a name is imported from the module with the same name. */
	const isImportOf = (symbol: Symbol, specifier: string, name: string): boolean => {
		const node = symbol.declarations[0]?.resolve(project);
		return node !== undefined && ast.isImportSpecifier(node)
			&& textOf(node.propertyName ?? node.name) === name
			&& textOf((node.parent.parent.parent as ast.ImportDeclaration).moduleSpecifier) === specifier;
	};

	const includeStatement = (statement: ast.Node): void => {
		if (includedStatements.has(statement)) {
			return;
		}

		// A relative `declare module "./x" { ... }` is a module augmentation of a
		// sibling file. Once bundled there is no "./x" module anymore, so its
		// declarations have to be promoted to top-level (that is also what
		// dts-bundle-generator does). Non-relative ones are kept as-is.
		if (isRelativeDeclareModule(statement) && ast.isModuleDeclaration(statement)
			&& statement.body !== undefined && ast.isModuleBlock(statement.body)) {
			includedStatements.add(statement);
			for (const inner of statement.body.statements) {
				includeStatement(inner);
			}
			return;
		}

		includedStatements.add(statement);
		statements.push(statement);
		scanReferences(statement);
	};

	// ---- entry exports ---------------------------------------------------------
	const externalStars = new Map<string, { typeOnly: boolean }>();
	for (const { specifier, typeOnly } of getExternalStars(entrySymbol)) {
		const existing = externalStars.get(textOf(specifier));
		externalStars.set(textOf(specifier), { typeOnly: typeOnly && existing?.typeOnly !== false });
	}
	const exports: Array<{ name: string; target: Target; typeOnly: boolean }> = [];
	if (hasExportEquals(entrySourceFile)) {
		fail(entrySourceFile.statements.find((x) => ast.isExportAssignment(x))!, '`export =` is not supported.');
	}
	/** Whether a class, or another value, is only exported as a type, e.g. `export type { Foo }`. */
	const isTypeOnlyExport = (symbol: Symbol): boolean => {
		if (!(symbol.flags & SymbolFlags.Alias) || !(resolveAlias(symbol).flags & SymbolFlags.Value)) {
			return false;
		}
		const visited = new Set<Symbol>();
		let current: Symbol | undefined = symbol;
		while (current && current.flags & SymbolFlags.Alias && !visited.has(current)) {
			visited.add(current);
			for (const declaration of current.declarations) {
				const node = declaration.resolve(project);
				if (!node || classify(node.getSourceFile()) !== 'inlined') {
					continue;
				}
				if ((ast.isExportSpecifier(node) && (node.isTypeOnly || (node.parent.parent as ast.ExportDeclaration).isTypeOnly))
					|| (ast.isImportSpecifier(node) && (node.isTypeOnly || isTypeOnlyClause(node.parent.parent)))
					|| (ast.isImportClause(node) && isTypeOnlyClause(node))) {
					return true;
				}
			}
			current = checker.getImmediateAliasedSymbol(current) ?? undefined;
		}
		return false;
	};
	for (const exp of entryExports) {
		// the bundle has an `export * from` for the ones of the external modules
		const file = symbolSourceFile(exp);
		if (file && classify(file) !== 'inlined') {
			continue;
		}
		exports.push({ name: exp.name, target: getTarget(exp, exp.declarations[0]?.resolve(project) ?? entrySourceFile), typeOnly: isTypeOnlyExport(exp) });
	}

	lap('collect entry exports');
	const crawl = (): void => {
		while (queue.length > 0) {
			includeSymbol(queue.pop()!);
		}
	};
	crawl();

	// `--inline-declare-global` / `--inline-declare-externals`: bring over the `declare
	// global` and `declare module "pkg"` blocks of the inlined files, since they would
	// otherwise be lost together with the files they came from.
	lap('crawl references');
	if (options.inlineDeclareGlobals || options.inlineDeclareExternals) {
		for (const fileName of program.getSourceFileNames()) {
			const sourceFile = program.getSourceFile(fileName);
			if (!sourceFile || classify(sourceFile) !== 'inlined') {
				continue;
			}
			for (const statement of sourceFile.statements) {
				if (!ast.isModuleDeclaration(statement)) {
					continue;
				}
				if (isGlobalAugmentation(statement)) {
					if (options.inlineDeclareGlobals) {
						includeStatement(statement);
					}
					continue;
				}
				if (options.inlineDeclareExternals && ast.isStringLiteral(statement.name) && !isRelativeDeclareModule(statement)) {
					includeStatement(statement);
				}
			}
		}
		// what the blocks refer to
		crawl();
	}

	lap('augmentations');
	// ---- names -----------------------------------------------------------------
	const groups: NameGroup[] = [];
	const groupsByStatement = new Map<ast.Node, NameGroup[]>();
	const groupsByName = new Map<string, NameGroup[]>();
	for (const st of statements) {
		const own: NameGroup[] = [];
		groupsByStatement.set(st, own);
		const names = isAnonymous(st) ? [''] : getNameNodes(st).map((x) => x.text);
		names.forEach((name, index) => {
			const sameName = groupsByName.get(name) ?? [];
			// Two declarations of the *same* symbol (interface/namespace/function merging):
			// they must keep the name so TypeScript merges them in the bundle.
			let group = sameName.find((x) => {
				if (name === '') {
					// the overloads of a function
					return x.statements[0].getSourceFile() === st.getSourceFile();
				}
				const other = getNameNodes(x.statements[0]).find((y) => y.text === name);
				return other && symbolAt(other) === symbolAt(getNameNodes(st)[index]);
			});
			if (!group) {
				group = { originalName: name, finalName: '', statements: [], exportedNames: new Set() };
				groups.push(group);
				groupsByName.set(name, [...sameName, group]);
			}
			group.statements.push(st);
			own.push(group);
		});
	}

	const groupBySymbol = new Map<Symbol, NameGroup | undefined>();
	const getGroup = (symbol: Symbol): NameGroup | undefined => {
		if (!groupBySymbol.has(symbol)) {
			let group: NameGroup | undefined;
			for (const declaration of symbol.declarations) {
				const node = declaration.resolve(project);
				const statement = node && getTopLevelStatement(node);
				const own = statement && groupsByStatement.get(statement);
				if (!own) {
					continue;
				}
				if (isAnonymous(statement)) {
					group = node === statement ? own[0] : undefined;
				} else {
					const name = (node as { name?: ast.Node }).name;
					group = own[getNameNodes(statement).findIndex((x) => x === name)];
				}
				if (group) {
					break;
				}
			}
			groupBySymbol.set(symbol, group);
		}
		return groupBySymbol.get(symbol);
	};

	/** The ones that the entry only exports as a type, so their statements have no `export`. */
	const typeOnlyGroups = new Set<NameGroup>();
	for (const { name, target, typeOnly } of exports) {
		if (target.kind === 'local') {
			const group = getGroup(target.symbol);
			if (!group) {
				fail(entryExports.find((x) => x.name === name)?.declarations[0]?.resolve(project) ?? entrySourceFile,
					`The export "${name}" is not supported, as it is not a declaration at the top level of a file.`);
			}
			group!.exportedNames.add(name);
			if (typeOnly) {
				typeOnlyGroups.add(group!);
			}
		}
	}

	lap('export mapping');
	// ---- name collision resolution ----------------------------------------------
	/** Names of type parameters, parameters and members of namespaces, which hide a top-level one with the same name. */
	const getInnerNames = (statement: ast.Node): Set<string> => {
		const names = new Set<string>();
		const visit = (node: ast.Node): void => {
			if (node !== statement) {
				if (ast.isTypeParameterDeclaration(node) || ast.isParameterDeclaration(node)) {
					if (ast.isIdentifier(node.name)) {
						names.add(node.name.text);
					}
				} else if (node.parent && ast.isModuleBlock(node.parent)) {
					getNameNodes(node).forEach((x) => names.add(x.text));
				}
			}
			node.forEachChild(visit);
		};
		visit(statement);
		return names;
	};

	/** Whether a name means something else where a node is, e.g. a type parameter of its function. */
	const isHidden = (node: ast.Node, statement: ast.Node, name: string): boolean => {
		const has = (x: ast.Node): boolean => (ast.isTypeParameterDeclaration(x) || ast.isParameterDeclaration(x))
			&& ast.isIdentifier(x.name) && x.name.text === name;
		const infers = (x: ast.Node): boolean => (ast.isInferTypeNode(x) && has(x.typeParameter)) || x.forEachChild((y) => infers(y) || undefined) === true;
		for (let parent = node.parent; parent; parent = parent.parent) {
			if (parent.forEachChild((x) => (has(x) || (ast.isModuleBlock(parent) && x !== statement && getNameNodes(x).some((y) => y.text === name))) || undefined)
				|| (ast.isConditionalTypeNode(parent) && infers(parent.extendsType))) {
				return true;
			}
			if (parent === statement) {
				break;
			}
		}
		return false;
	};

	const takenNames = new Map<string, NameGroup | undefined>();
	globalNames.forEach((name) => takenNames.set(name, undefined));

	let innerNames: Set<string> | undefined;
	const getFreeName = (name: string): string => {
		innerNames ??= new Set(statements.flatMap((x) => [...getInnerNames(x)]));
		let suffix = 2;
		while (takenNames.has(`${name}${suffix}`) || innerNames.has(`${name}${suffix}`)) {
			suffix++;
		}
		return `${name}${suffix}`;
	};
	const take = (group: NameGroup, name: string): void => {
		group.finalName = name;
		takenNames.set(name, group);
	};

	for (const group of new Set(statements.flatMap((st) => groupsByStatement.get(st)!))) {
		const name = group.originalName;
		if (name === '') {
			continue;
		}
		const existing = takenNames.get(name);
		if (!takenNames.has(name)) {
			take(group, name);
		} else if (existing && group.exportedNames.has(name) && !existing.exportedNames.has(name)) {
			// the declaration that the entry exports with this name keeps it
			take(existing, getFreeName(name));
			take(group, name);
		} else {
			take(group, getFreeName(name));
		}
	}

	const isIdentifierName = (name: string): boolean => /^[\p{ID_Start}$_][\p{ID_Continue}$]*$/u.test(name);
	const chooseName = (...names: string[]): string => {
		const name = names.find((x) => isIdentifierName(x) && x !== 'default' && !takenNames.has(x))
			?? getFreeName(names.find((x) => isIdentifierName(x) && x !== 'default') ?? '_default');
		takenNames.set(name, undefined);
		return name;
	};
	for (const group of groups) {
		if (group.originalName === '') {
			group.finalName = chooseName('_default');
		}
	}
	for (const record of importRecords) {
		record.finalName = chooseName(...(record.kind === 'named' ? [record.name, record.localName] : [record.localName]));
	}
	for (const record of namespaceRecords.values()) {
		record.finalName = chooseName(record.preferredName);
	}

	const getFinalName = (target: Target): string | undefined =>
		target.kind === 'local' ? getGroup(target.symbol)?.finalName : target.record.finalName;

	lap('collision resolution');
	// ---- emit ---------------------------------------------------------------------
	const parts: string[] = [];

	// imports
	const importLines: string[] = [];
	const specifiers = [...new Set(importRecords.map((x) => x.specifier))].sort((a, b) => a.localeCompare(b));
	for (const specifier of specifiers) {
		const records = importRecords.filter((x) => x.specifier === specifier);
		const names = records.filter((x) => x.kind === 'named')
			.map((x) => x.name === x.finalName ? x.name : `${isIdentifierName(x.name) ? x.name : JSON.stringify(x.name)} as ${x.finalName}`)
			.sort((a, b) => a.localeCompare(b));
		if (names.length) {
			importLines.push(`import { ${names.join(', ')} } from '${specifier}';`);
		}
		for (const { kind, finalName } of records) {
			if (kind === 'default') {
				importLines.push(`import ${finalName} from '${specifier}';`);
			} else if (kind === 'namespace') {
				importLines.push(`import * as ${finalName} from '${specifier}';`);
			} else if (kind === 'equals') {
				importLines.push(`import ${finalName} = require('${specifier}');`);
			}
		}
	}

	// `/// <reference types="..." />`, which TypeScript keeps in a declaration file if it is needed
	const directives = new Set<string>();
	for (const fileName of program.getSourceFileNames()) {
		const sourceFile = program.getSourceFile(fileName);
		if (!sourceFile || classify(sourceFile) !== 'inlined') {
			continue;
		}
		sourceFile.typeReferenceDirectives?.forEach((x) => directives.add(`/// <reference types="${x.fileName}" />`));
		sourceFile.libReferenceDirectives?.forEach((x) => directives.add(`/// <reference lib="${x.fileName}" />`));
	}
	if (directives.size) {
		parts.push([...directives].join('\n'));
	}
	if (importLines.length) {
		parts.push(importLines.join('\n'));
	}

	// statements: entry-file declarations first, then the rest (stable order)
	// Emit in the compiler's own file order (dependency-first, like
	// `program.getSourceFiles()`) and source order within each file. This keeps the
	// output comparable with dts-bundle-generator's, which walks the program too.
	const sourceFileOrder = new Map<string, number>();
	program.getSourceFileNames().forEach((fileName, index) => {
		sourceFileOrder.set(fileName, index);
	});
	const statementOrder = new Map<ast.Node, number>();
	statements.forEach((statement, index) => {
		statementOrder.set(statement, index);
	});

	const orderedStatements = [...new Set(statements)].sort((a, b) => {
		const aFile = a.getSourceFile().fileName;
		const bFile = b.getSourceFile().fileName;
		if (aFile !== bFile) {
			return (sourceFileOrder.get(aFile) ?? Number.MAX_SAFE_INTEGER)
				- (sourceFileOrder.get(bFile) ?? Number.MAX_SAFE_INTEGER);
		}
		if (a.pos !== b.pos) {
			return a.pos - b.pos;
		}
		return (statementOrder.get(a) ?? 0) - (statementOrder.get(b) ?? 0);
	});

	// Emit the *original source text* of each statement and apply edits (renames and
	// modifier changes) as text ranges. Printing the AST would drop every JSDoc
	// comment and reformat the code, which makes the bundle impossible to diff
	// against dts-bundle-generator's output.
	interface TextEdit {
		start: number;
		end: number;
		text: string;
	}

	const modifierKeywords = new Set<ast.SyntaxKind>([
		ast.SyntaxKind.ExportKeyword,
		ast.SyntaxKind.DefaultKeyword,
		ast.SyntaxKind.DeclareKeyword,
	]);

	const emitStatementText = (statement: ast.Node, keepExport: boolean): string => {
		const sourceFile = statement.getSourceFile();
		const edits: TextEdit[] = [];

		// names
		const own = groupsByStatement.get(statement)!;
		getNameNodes(statement).forEach((node, index) => {
			const { finalName } = own[index];
			if (finalName !== node.text) {
				// `{ a }` declares and reads the same name
				const isShorthand = ast.isBindingElement(node.parent) && ast.isObjectBindingPattern(node.parent.parent)
					&& !node.parent.propertyName && !node.parent.dotDotDotToken;
				edits.push({ start: node.getStart(sourceFile), end: node.getEnd(), text: isShorthand ? `${node.text}: ${finalName}` : finalName });
			}
		});
		if (isAnonymous(statement)) {
			const keyword = ast.isClassDeclaration(statement) ? 'class' : 'function';
			const modifierEnd = ((statement as { modifiers?: readonly ast.Node[] }).modifiers ?? []).at(-1)?.getEnd() ?? statement.getStart(sourceFile);
			const position = sourceFile.text.indexOf(keyword, modifierEnd) + keyword.length;
			edits.push({ start: position, end: position, text: ` ${own[0].finalName}` });
		}

		for (const { node, target, start, prefix, suffix, required } of references.get(statement) ?? []) {
			const name = getFinalName(target);
			if (name === undefined) {
				if (required) {
					fail(node, `"${node.getText(sourceFile)}" can't be included in the bundle, as it is not a declaration at the top level of a file.`);
				}
				continue;
			}
			const from = start ?? node.getStart(sourceFile);
			const text = `${prefix ?? ''}${name}${(name !== node.getText(sourceFile) && suffix) || ''}`;
			if (text === sourceFile.text.slice(from, node.getEnd())) {
				continue;
			}
			if (isHidden(node, statement, name)) {
				fail(node, `"${node.getText(sourceFile)}" is "${name}" in the bundle, which means something else here. Rename one of them.`);
			}
			edits.push({ start: from, end: node.getEnd(), text });
		}

		// modifiers: `export`/`declare` are added or removed to match what the bundle needs.
		const modifiers = ((statement as { modifiers?: readonly ast.Node[] }).modifiers ?? [])
			.filter((modifier) => modifierKeywords.has(modifier.kind));

		const hasExport = modifiers.some((modifier) => modifier.kind === ast.SyntaxKind.ExportKeyword);
		const hasDeclare = modifiers.some((modifier) => modifier.kind === ast.SyntaxKind.DeclareKeyword);

		for (const modifier of modifiers) {
			// `declare` is never removed: `export declare class` is valid, and dropping it
			// from a non-exported value declaration would require re-adding it right away
			const shouldRemove = modifier.kind === ast.SyntaxKind.DefaultKeyword
				|| (!keepExport && modifier.kind === ast.SyntaxKind.ExportKeyword);
			if (!shouldRemove) {
				continue;
			}
			let end = modifier.getEnd();
			// swallow the whitespace that follows the keyword
			while (end < sourceFile.text.length && (sourceFile.text[end] === ' ' || sourceFile.text[end] === '\t')) {
				end += 1;
			}
			edits.push({ start: modifier.getStart(sourceFile), end, text: '' });
		}

		// keyword(s) to add in front of the statement, in this order
		const prefix: string[] = [];
		if (keepExport && !hasExport) {
			// the declaration is exported by the entry but written without `export` in its file
			prefix.push('export');
		}
		// a value declaration without `export` has to be `declare`d in a .d.ts
		if (VALUABLE_KINDS.has(statement.kind) && !keepExport && !hasDeclare) {
			prefix.push('declare');
		}
		if (prefix.length !== 0) {
			const insertAt = statement.getStart(sourceFile);
			edits.push({ start: insertAt, end: insertAt, text: `${prefix.join(' ')} ` });
		}

		let text = sourceFile.text.slice(statement.getFullStart(), statement.getEnd());
		const baseOffset = statement.getFullStart();
		const sortedEdits = [...edits].sort((a, b) => b.start - a.start);
		for (const edit of sortedEdits) {
			text = text.slice(0, edit.start - baseOffset) + edit.text + text.slice(edit.end - baseOffset);
		}

		// the bundle has the ones that it needs at the start
		text = text.replace(/^[ \t]*\/\/\/\s*<reference\s.*\r?\n/gm, '');

		// drop the blank lines that belonged to the previous statement
		text = text.replace(/^(?:[ \t]*\r?\n)+/, '');

		// dedent: a statement promoted out of an indented block (e.g. the body of an inlined
		// relative `declare module "./x"`) carries its original indentation
		const statementStart = statement.getStart(sourceFile);
		const lineStart = sourceFile.text.lastIndexOf('\n', statementStart - 1) + 1;
		const indent = sourceFile.text.slice(lineStart, statementStart);
		if (indent !== '') {
			const lines = text.split('\n');
			lines[0] = lines[0].trimStart();
			for (let index = 1; index < lines.length; index += 1) {
				if (lines[index].startsWith(indent)) {
					lines[index] = lines[index].slice(indent.length);
				}
			}
			text = lines.join('\n');
		}

		return text.trimEnd();
	};

	// dts-bundle-generator joins top-level statements with a single newline (only separate
	// sections - banner, imports, statements, exports - are separated by a blank line)
	lap('imports + ordering');
	const statementTexts: string[] = [];
	const exportedGroups = new Set<NameGroup>();
	for (const st of orderedStatements) {
		const isTypeStatement = ast.isInterfaceDeclaration(st) || ast.isTypeAliasDeclaration(st);
		// a statement keeps `export` if the entry exports all of its names as they are, else they are in the
		// export block; `exportReferencedTypes` also exports the other types
		const own = groupsByStatement.get(st)!;
		const keepExport = (own.length !== 0 && own.every((x) => x.exportedNames.has(x.finalName) && !typeOnlyGroups.has(x)))
			|| (isTypeStatement && options.exportReferencedTypes && !exports.some((x) => x.name === own[0].finalName));
		if (keepExport) {
			own.forEach((x) => exportedGroups.add(x));
		}
		if (process.env.DTSBUNDLER_DEBUG !== undefined) {
			const name = (st as { name?: ast.Identifier }).name?.text ?? '?';
			console.error(`[dtsbundler] ${name}: kind=${ast.SyntaxKind[st.kind]} keepExport=${Boolean(keepExport)}`);
		}
		statementTexts.push(emitStatementText(st, keepExport));
	}
	lap('emit statements');
	for (const { finalName, members } of namespaceRecords.values()) {
		const names = members.map(({ name, target }) => {
			const local = getFinalName(target);
			return local === name ? name : `${local} as ${name}`;
		});
		statementTexts.push(names.length ? `declare namespace ${finalName} {\n\texport {\n\t\t${names.sort().join(',\n\t\t')},\n\t};\n}`
			: `declare namespace ${finalName} {}`);
	}
	if (statementTexts.length !== 0) {
		parts.push(statementTexts.join('\n'));
	}

	// export block: the names that are not exported by their statements
	const exportEntries: string[] = [];
	for (const { name, target, typeOnly } of exports) {
		const local = getFinalName(target);
		if (local === name && target.kind === 'local' && exportedGroups.has(getGroup(target.symbol)!)) {
			continue;
		}
		exportEntries.push((typeOnly ? 'type ' : '') + (local === name ? name : `${local} as ${isIdentifierName(name) ? name : JSON.stringify(name)}`));
	}
	lap('export block');
	if (exportEntries.length) {
		parts.push(`export {\n\t${[...new Set(exportEntries)].sort().join(',\n\t')},\n};`);
	}

	if (externalStars.size) {
		parts.push([...externalStars].map(([x, { typeOnly }]) => `export ${typeOnly ? 'type ' : ''}* from '${x}';`).join('\n'));
	}

	parts.push('export {};');

	return parts.join('\n\n');
}