import * as path from 'node:path';

import { SignatureKind, SymbolFlags, type Program, type Symbol, type Type } from 'typescript/sync';
import * as ast from 'typescript/ast';

import { findTag, paramText, parseComment, replaceInlineLinks, type DocComment } from './comments';
import { code, escapeName, PageWriter, slug } from './markdown';
import {
	entityText, hasModifier, isOptional, parameterName, propertyName, TypeWriter, typeLiterals, visibleParameters, withoutUndefined,
	type SignatureNode
} from './type-writer';

export interface GenerateOptions {
	/** The name of the package, which is the title of the docs. */
	name: string;
	/** The folder that the paths of the source files are written relative to. */
	baseDir: string;
	/** Gets the URL of a source file. */
	getSourceUrl?: (fileName: string) => string | undefined;
	/** Receives the problems of the comments, e.g. links that can't be resolved. */
	onWarning?: (message: string) => void;
}

type PageKind = 'namespace' | 'class' | 'interface' | 'enum' | 'alias' | 'variable' | 'function';

const KINDS: Record<PageKind, { folder: string; title: string; group: string }> = {
	namespace: { folder: 'namespaces', title: 'Namespace', group: 'Namespaces' },
	enum: { folder: 'enumerations', title: 'Enumeration', group: 'Enumerations' },
	class: { folder: 'classes', title: 'Class', group: 'Classes' },
	interface: { folder: 'interfaces', title: 'Interface', group: 'Interfaces' },
	alias: { folder: 'type-aliases', title: 'Type Alias', group: 'Type Aliases' },
	variable: { folder: 'variables', title: 'Variable', group: 'Variables' },
	function: { folder: 'functions', title: 'Function', group: 'Functions' },
};

interface Page {
	kind: PageKind;
	name: string;
	path: string;
	/** Undefined for the root. */
	parent: Page | undefined;
	symbol: Symbol;
	declarations: ast.Node[];
	children: Page[];
	/** Other names that the same declarations are exported with. */
	references: Array<{ name: string; target: Page }>;
	/** Of a class or interface. */
	members: Member[];
	bases: Base[];
	extendedBy: Page[];
}

type MemberKind = 'constructor' | 'property' | 'accessor' | 'method' | 'index' | 'call';

interface Member {
	name: string;
	kind: MemberKind;
	isStatic: boolean;
	declarations: ast.Node[];
	/** The type that declares it. */
	owner: string;
	comment: DocComment | undefined;
	anchor: string;
}

interface Base {
	relation: 'extends' | 'implements';
	node: ast.TypeNode;
	page: Page | undefined;
	/** The members of a type that has no page, which are written as the members of the types that extend it. */
	members: Member[];
	/** The members of a type that is not a class or interface, e.g. `Pick<X, "a">`. */
	aliased: readonly Symbol[];
	bases: Base[];
}

const MEMBER_GROUPS: Array<[MemberKind, string]> = [
	['constructor', 'Constructors'], ['property', 'Properties'], ['accessor', 'Accessors'], ['method', 'Methods'],
];

/** Tags that are written in their own place, or only matter to tools. */
const PLACED_TAGS = new Set(['param', 'typeparam', 'template', 'returns', 'return', 'type', 'packagedocumentation', 'internal',
	'inheritdoc', 'property', 'module', 'private', 'protected', 'public', 'readonly', 'override', 'virtual', 'sealed', 'non']);

/** Tags without a text of their own, which are written as a label. */
const LABEL_TAGS = new Set(['experimental', 'alpha', 'beta', 'eventproperty']);

const ANY_MEANING = SymbolFlags.Value | SymbolFlags.Type | SymbolFlags.Namespace | SymbolFlags.Alias;

/**
 * Generates the pages of the docs of a package.
 * @returns The content of the pages by their path.
 */
export function generateDocs(program: Program, entryPath: string, options: GenerateOptions): Map<string, string> {
	return new Generator(program, options).generate(entryPath);
}

class Generator {
	private readonly project;
	private readonly checker;
	private readonly stripInternal: boolean;
	private readonly pages: Page[] = [];
	/** The pages by the declarations they document. A declaration may have only one. */
	private readonly pageOf = new Map<ast.Node, Page>();
	/** The members that are written on the pages, with their anchors. */
	private readonly membersOf = new Map<Page, Member[]>();
	private readonly memberOf = new Map<ast.Node, { page: Page; member: Member }>();
	private readonly pagesByName = new Map<string, Page>();
	private readonly symbols = new Map<ast.Node, Symbol | undefined>();
	/** The paths of the pages in lower case, as names that differ only by case are the same file on Windows. */
	private readonly paths = new Set<string>();
	private readonly warnings = new Set<string>();
	/** The sources of the members that are written on the page. */
	private readonly sources = new Set<string>();
	/** The page that is written, which the links are relative to. */
	private current!: Page;
	/** The node whose type the checker infers, for the names in that type. */
	private location: ast.Node | undefined;
	private readonly types: TypeWriter;

	constructor(private readonly program: Program, private readonly options: GenerateOptions) {
		this.project = program.getProject();
		this.checker = this.project.checker;
		this.stripInternal = (program.getCompilerOptions() as { stripInternal?: boolean }).stripInternal === true;
		this.types = new TypeWriter({
			ofNode: (node) => this.linkOfSymbol(this.symbolAt(node)),
			ofName: (name) => {
				// the code there may have e.g. a type of the browser with the same name
				const [first, ...rest] = name.split('.');
				let symbol = this.location && this.checker.resolveName(first, ANY_MEANING, this.location);
				for (const part of rest) {
					const parent: Symbol | undefined = symbol && this.resolveAlias(symbol);
					symbol = parent && [...parent.getExports().values()].find((x) => x.name === part);
				}
				if (symbol) {
					return this.linkOfSymbol(this.resolveAlias(symbol));
				}
				const page = this.pagesByName.get(name);
				return page && page !== this.current ? this.linkTo(page) : undefined;
			},
		});
	}

	generate(entryPath: string): Map<string, string> {
		const entry = this.program.getSourceFile(entryPath);
		const module = entry && this.checker.getSymbolAtLocation(entry);
		if (!entry || !module) {
			throw new Error(`"${entryPath}" is not a module`);
		}

		const root: Page = this.createPage('namespace', this.options.name, 'README.md', undefined, module, [entry]);
		this.addExports(root, module, '');
		for (const page of this.pages) {
			if (page.kind === 'class' || page.kind === 'interface') {
				this.addMembers(page);
			} else if (page.kind === 'alias' || page.kind === 'variable') {
				page.members = this.createMembers(literalMembers(page.declarations[0]), page.name);
			} else if (page.kind === 'enum') {
				page.members = page.declarations.flatMap((x) => (x as ast.EnumDeclaration).members)
					.map((x) => this.createMember(propertyName(x.name), 'property', [x], page.name))
					.sort(byName);
			}
		}
		for (const page of this.pages) {
			page.bases.filter((x) => x.relation === 'extends').forEach((x) => {
				if (x.page && !x.page.extendedBy.includes(page)) {
					x.page.extendedBy.push(page);
				}
			});
			for (const member of this.allMembers(page)) {
				member.declarations.filter((x) => !this.memberOf.has(x) || page.members.includes(member))
					.forEach((x) => this.memberOf.set(x, { page, member }));
			}
		}

		const result = new Map<string, string>();
		for (const page of [root, ...this.pages]) {
			this.current = page;
			this.sources.clear();
			result.set(page.path, page.kind === 'namespace' ? this.writeNamespace(page) : this.writePage(page));
		}
		return result;
	}

	// ---- pages -----------------------------------------------------------------

	private createPage(kind: PageKind, name: string, pagePath: string, parent: Page | undefined, symbol: Symbol, declarations: ast.Node[]): Page {
		return { kind, name, path: pagePath, parent, symbol, declarations, children: [], references: [], members: [], bases: [], extendedBy: [] };
	}

	private uniquePath(pagePath: string): string {
		let result = pagePath;
		for (let i = 1; this.paths.has(result.toLowerCase()); i++) {
			result = pagePath.replace(/(\/README)?\.md$/, `-${i}$&`);
		}
		this.paths.add(result.toLowerCase());
		return result;
	}

	private addExports(parent: Page, module: Symbol, folder: string): void {
		const exports = [...this.checker.getExportsOfModule(module)].map((symbol) => ({ name: symbol.name, symbol, target: this.resolveAlias(symbol) }));
		// a declaration that is exported with more than one name has its page with its own name
		exports.sort((x, y) => Number(x.name !== x.target.name) - Number(y.name !== y.target.name) || byName(x, y));

		for (const { name, target } of exports) {
			const declarations = target.declarations.map((x) => x.resolve(this.project)).filter((x) => x !== undefined) as ast.Node[];
			if (declarations.length === 0 || (this.stripInternal && declarations.every((x) => findTag(this.commentOf(x), 'internal')))) {
				continue;
			}

			const existing = declarations.map((x) => this.pageOf.get(x)).find((x) => x !== undefined);
			if (existing) {
				parent.references.push({ name, target: existing });
				continue;
			}

			const byKind = new Map<PageKind, ast.Node[]>();
			for (const declaration of declarations) {
				const kind = pageKind(declaration);
				if (kind) {
					byKind.set(kind, [...byKind.get(kind) ?? [], declaration]);
				}
			}
			// an interface that is merged with a class is a part of it
			if (byKind.has('class') && byKind.has('interface')) {
				byKind.set('class', [...byKind.get('class')!, ...byKind.get('interface')!]);
				byKind.delete('interface');
			}

			for (const [kind, nodes] of byKind) {
				// the same layout that typedoc has, so that the links to the docs stay valid
				const pagePath = this.uniquePath(kind === 'namespace' ?
					`${folder}${folder ? '' : `${this.options.name.split('/')[0]}/`}namespaces/${name}/README.md` :
					`${folder}${KINDS[kind].folder}/${name}.md`);
				const page = this.createPage(kind, name, pagePath, parent, target, nodes);
				parent.children.push(page);
				this.pages.push(page);
				nodes.forEach((x) => this.pageOf.set(x, page));
				// the types in the namespaces are not known by their name alone
				if (!parent.parent && (!this.pagesByName.has(name) || isTypeKind(kind))) {
					this.pagesByName.set(name, page);
				}
				if (kind === 'namespace') {
					this.addExports(page, target, pagePath.slice(0, -'README.md'.length));
				}
			}
		}
		parent.children.sort(byName);
		parent.references.sort(byName);
	}

	// ---- members ---------------------------------------------------------------

	private addMembers(page: Page): void {
		const nodes = page.declarations as Array<ast.ClassDeclaration | ast.InterfaceDeclaration>;
		page.members = this.createMembers(nodes.flatMap((x) => [...x.members] as ast.Node[]), page.name);
		page.bases = this.createBases(nodes, new Set(page.declarations));
	}

	private createBases(nodes: readonly ast.Node[], visited: Set<ast.Node>): Base[] {
		const bases: Base[] = [];
		for (const node of nodes as Array<ast.ClassDeclaration | ast.InterfaceDeclaration>) {
			for (const clause of node.heritageClauses ?? []) {
				for (const type of clause.types as readonly ast.Node[]) {
					const symbol = this.symbolAt(heritageName(type));
					const declarations = symbol ? this.declarationsOf(symbol) : [];
					const page = symbol && this.pageOfSymbol(symbol);
					const base: Base = {
						relation: clause.token === ast.SyntaxKind.ImplementsKeyword ? 'implements' : 'extends',
						node: type as ast.TypeNode, page, members: [], bases: [],
						aliased: declarations.some((x) => ast.isTypeAliasDeclaration(x)) ? this.checker.getPropertiesOfType(this.checker.getTypeAtLocation(type)) : [],
					};
					const local = declarations.filter((x) => (ast.isClassDeclaration(x) || ast.isInterfaceDeclaration(x)) &&
						!visited.has(x) && !this.isExternal(x)) as Array<ast.ClassDeclaration | ast.InterfaceDeclaration>;
					if (!page && local.length) {
						local.forEach((x) => visited.add(x));
						base.members = this.createMembers(local.flatMap((x) => [...x.members] as ast.Node[]), entityText(heritageName(type)));
						base.bases = this.createBases(local, visited);
					}
					bases.push(base);
				}
			}
		}
		return bases;
	}

	private createMembers(nodes: readonly ast.Node[], owner: string): Member[] {
		const groups = new Map<string, { name: string; kind: MemberKind; nodes: ast.Node[] }>();
		const add = (name: string, kind: MemberKind, node: ast.Node): void => {
			const key = `${hasModifier(node, ast.SyntaxKind.StaticKeyword)}:${kind}:${name}`;
			const group = groups.get(key) ?? { name, kind, nodes: [] };
			group.nodes.push(node);
			groups.set(key, group);
		};

		for (const node of nodes) {
			const name = (node as { name?: ast.Node }).name;
			if (hasModifier(node, ast.SyntaxKind.PrivateKeyword) || (name && ast.isPrivateIdentifier(name))) {
				continue;
			}
			if (ast.isConstructorDeclaration(node) || ast.isConstructSignatureDeclaration(node)) {
				add('constructor', 'constructor', node);
				if (ast.isConstructorDeclaration(node)) {
					node.parameters.filter((x) => x.modifiers?.length && !hasModifier(x, ast.SyntaxKind.PrivateKeyword))
						.forEach((x) => add(parameterName(x), 'property', x));
				}
			} else if (ast.isGetAccessorDeclaration(node) || ast.isSetAccessorDeclaration(node)) {
				add(propertyName(name), 'accessor', node);
			} else if (ast.isMethodDeclaration(node) || ast.isMethodSignatureDeclaration(node)) {
				add(propertyName(name), 'method', node);
			} else if (ast.isPropertyDeclaration(node) || ast.isPropertySignatureDeclaration(node) || ast.isPropertyAssignment(node) ||
				ast.isShorthandPropertyAssignment(node)) {
				// one with a function as its value is the same as a method to its callers
				add(propertyName(name), functionOf(node) ? 'method' : 'property', node);
			} else if (ast.isIndexSignatureDeclaration(node)) {
				add('', 'index', node);
			} else if (ast.isCallSignatureDeclaration(node)) {
				add('', 'call', node);
			}
		}

		return [...groups.values()]
			.filter((x) => !this.stripInternal || !x.nodes.every((y) => findTag(this.commentOf(y), 'internal')))
			.map((x) => this.createMember(x.name, x.kind, withoutImplementation(x.nodes), owner))
			.sort((x, y) => Number(x.isStatic) - Number(y.isStatic) || byName(x, y));
	}

	private createMember(name: string, kind: MemberKind, declarations: ast.Node[], owner: string): Member {
		const comment = declarations.map((x) => this.commentOf(x)).find((x) => x !== undefined);
		return { name, kind, isStatic: hasModifier(declarations[0], ast.SyntaxKind.StaticKeyword), declarations, owner, comment, anchor: '' };
	}

	/** The members that are written on the page: its own, and the ones of the bases that have no page. */
	private allMembers(page: Page): Member[] {
		const cached = this.membersOf.get(page);
		if (cached) {
			return cached;
		}
		const members = [...page.members];
		const seen = new Set(members.map(memberKey));
		const visit = (bases: readonly Base[]): void => bases.filter((x) => x.relation === 'extends').forEach((base) => {
			for (const member of base.members) {
				if (!seen.has(memberKey(member)) && (member.kind !== 'constructor' || page.kind === 'class')) {
					seen.add(memberKey(member));
					members.push({ ...member });
				}
			}
			visit(base.bases);
		});
		visit(page.bases);
		members.sort((x, y) => Number(x.isStatic) - Number(y.isStatic) || byName(x, y));
		setAnchors(members);
		this.membersOf.set(page, members);
		return members;
	}

	/** Finds the members of the base types with a page, nearest first. */
	private *inheritedFrom(bases: readonly Base[], relation?: Base['relation'], visited = new Set<Page>()): Generator2<[Page, Member[]]> {
		for (const base of bases) {
			if (relation && base.relation !== relation) {
				continue;
			}
			if (base.page) {
				if (!visited.has(base.page)) {
					visited.add(base.page);
					yield [base.page, this.allMembers(base.page)];
					yield* this.inheritedFrom(base.page.bases, 'extends', visited);
				}
			} else {
				yield* this.inheritedFrom(base.bases, 'extends', visited);
			}
		}
	}

	private findBase(page: Page, member: Member, relation: Base['relation']): { page: Page; member: Member } | undefined {
		for (const [base, members] of this.inheritedFrom(page.bases, relation)) {
			const found = members.find((x) => x.name === member.name && x.isStatic === member.isStatic && x.kind !== 'index' && x.kind !== 'call');
			if (found) {
				return { page: base, member: found };
			}
		}
		return undefined;
	}

	/** The comment of a member, or as an editor does, the one in its base types when it has none. */
	private docsOf(page: Page, member: Member): DocComment | undefined {
		if (member.comment && hasOwnDocs(member.comment)) {
			// it may leave the parameters to the one of the base type
			const isComplete = member.kind !== 'method' || member.comment.tags.some((x) => x.param) ||
				!member.declarations.some((x) => visibleParameters((functionOf(x) ?? x) as SignatureNode).length);
			const base = isComplete ? undefined : paramsOf(this.docsOf(page, { ...member, comment: undefined }));
			return base?.tags.length ? { ...member.comment, tags: [...member.comment.tags, ...base.tags] } : member.comment;
		}
		const hidden = hiddenComment(page.bases, member);
		if (hidden) {
			return hidden;
		}
		for (const relation of ['extends', 'implements'] as const) {
			const base = this.findBase(page, member, relation);
			const comment = base && this.docsOf(base.page, base.member);
			if (comment) {
				return comment;
			}
		}
		return member.comment;
	}

	// ---- writing ---------------------------------------------------------------

	private writeNamespace(page: Page): string {
		const writer = new PageWriter();
		if (page.parent) {
			writer.add(this.breadcrumb(page));
		}
		writer.heading(1, escapeName(page.name));
		const comment = page.parent ? this.commentOf(page.declarations[0]) : this.packageComment(page.declarations[0] as ast.SourceFile);
		this.writeComment(writer, comment, 2);

		for (const kind of Object.keys(KINDS) as PageKind[]) {
			const children = page.children.filter((x) => x.kind === kind);
			if (children.length) {
				writer.heading(2, KINDS[kind].group);
				writer.add(children.map((x) => {
					const name = escapeName(x.name);
					return `- [${this.isDeprecated(x) ? `~~${name}~~` : name}](${this.linkTo(x)})`;
				}).join('\n'));
			}
		}

		if (page.references.length) {
			writer.heading(2, 'References');
			page.references.forEach(({ name, target }, index) => {
				if (index) {
					writer.add('***');
				}
				writer.heading(3, escapeName(name));
				writer.add(`${name === target.name ? 'Re-exports' : 'Renames and re-exports'} [${escapeName(target.name)}](${this.linkTo(target)})`);
			});
		}
		return writer.toString();
	}

	private writePage(page: Page): string {
		const writer = new PageWriter();
		const node = page.declarations[0];
		const comment = page.declarations.map((x) => this.commentOf(x)).find((x) => x !== undefined);
		const callable = this.callableType(page);
		const aliased = callable ? [] : this.aliasedSignatures(page);

		writer.add(this.breadcrumb(page));
		const name = escapeName(page.name) + (page.kind === 'function' || callable || aliased.length ? '()' : '');
		const typeParameters = (node as { typeParameters?: readonly ast.TypeParameterDeclaration[] }).typeParameters ?? [];
		const titleParameters = typeParameters.length && page.kind !== 'function' ? `\\<${typeParameters.map((x) => x.name.text).join(', ')}\\>` : '';
		const isAbstract = hasModifier(node, ast.SyntaxKind.AbstractKeyword);
		writer.heading(1, `${isAbstract ? 'Abstract ' : ''}${KINDS[page.kind].title}: ${strike(name + titleParameters, findTag(comment, 'deprecated') !== undefined)}`);

		if (page.kind === 'function') {
			this.writeSignatures(writer, withoutImplementation(page.declarations.map((x) => functionOf(x) ?? x)) as SignatureNode[], page.name, 2,
				() => this.writeSource(writer, page), comment);
			return writer.toString();
		}

		if (page.kind === 'alias') {
			const alias = node as ast.TypeAliasDeclaration;
			const written = typeParameters.length ? `\\<${typeParameters.map((x) => code(x.name.text)).join(', ')}\\>` : '';
			writer.add(`> **${escapeName(page.name)}**${written} = ${this.types.writeOutline(alias.type)}`);
		} else if (page.kind === 'variable') {
			const variable = node as ast.VariableDeclaration;
			const keyword = (variable.parent.flags & ast.NodeFlags.Const) ? 'const' : 'let';
			writer.add(`> ${code(keyword)} **${escapeName(page.name)}**: ${this.typeOf(variable)}${initializerText(variable.initializer)}`);
		}

		this.writeSource(writer, page);
		this.writeComment(writer, comment, 2, aliased.length === 1);

		if (page.bases.length || page.extendedBy.length) {
			const list = (heading: string, items: string[]): void => {
				if (items.length) {
					writer.heading(2, heading);
					writer.add([...new Set(items)].map((x) => `- ${x}`).join('\n'));
				}
			};
			list('Extends', page.bases.filter((x) => x.relation === 'extends').map((x) => this.types.write(x.node)));
			list('Extended by', page.extendedBy.map((x) => `[${code(x.name)}](${this.linkTo(x)})`));
			list('Implements', page.bases.filter((x) => x.relation === 'implements').map((x) => this.types.write(x.node)));
		}

		this.writeTypeParameters(writer, typeParameters, comment, 2);
		if (callable) {
			this.writeParameters(writer, callable, comment, 2, page.kind === 'variable');
		}
		if (aliased.length === 1) {
			const signature = aliased[0];
			const target = this.commentOf(signature);
			const own = paramsOf(comment);
			const docs = target && own ? { ...target, tags: [...target.tags, ...own.tags] } : target ?? own;
			this.writeComment(writer, docs, 2, true);
			this.writeParameters(writer, signature, docs, 2, true);
			this.writeTags(writer, comment, 2);
			this.writeTags(writer, docs && { ...docs, tags: docs.tags.filter((x) => !findTag(comment, x.name.toLowerCase())) }, 2);
		} else if (aliased.length) {
			this.writeSignatures(writer, aliased, page.name, 2, undefined, paramsOf(comment));
		}
		this.writeMembers(writer, page);
		return writer.toString();
	}

	private writeMembers(writer: PageWriter, page: Page): void {
		const members = this.allMembers(page);

		if (page.kind === 'enum') {
			writer.heading(2, 'Enumeration Members');
			members.forEach((member, index) => {
				if (index) {
					writer.add('***');
				}
				const value = this.checker.getConstantValue(member.declarations[0]);
				writer.heading(3, strike(escapeName(member.name), findTag(member.comment, 'deprecated') !== undefined));
				writer.add(`> **${escapeName(member.name)}**: ${value === undefined ? '`number`' : code(JSON.stringify(value))}`);
				this.writeComment(writer, member.comment, 4);
			});
			return;
		}

		const indexes = members.filter((x) => x.kind === 'index').flatMap((x) => x.declarations) as ast.IndexSignatureDeclaration[];
		if (indexes.length) {
			writer.heading(2, 'Indexable');
			indexes.forEach((x) => {
				writer.add(`\\[${code(parameterName(x.parameters[0]))}: ${this.types.write(x.parameters[0].type!)}\\]: ${this.types.write(x.type!)}`);
				this.writeComment(writer, this.commentOf(x), 3);
			});
		}
		const calls = members.filter((x) => x.kind === 'call').flatMap((x) => x.declarations) as unknown as SignatureNode[];
		for (const call of calls) {
			writer.heading(2, 'Call Signature');
			this.writeSignature(writer, call, page.name, 3, paramsOf(page.declarations.map((x) => this.commentOf(x)).find((x) => x !== undefined)));
		}

		for (const [kind, heading] of MEMBER_GROUPS) {
			const group = members.filter((x) => x.kind === kind);
			if (group.length) {
				writer.heading(2, heading);
				group.forEach((member, index) => {
					if (index) {
						writer.add('***');
					}
					this.writeMember(writer, page, member);
				});
			}
		}
		this.writeInherited(writer, page, members);
	}

	private writeMember(writer: PageWriter, page: Page, member: Member): void {
		const node = member.declarations[0];
		const overridden = this.findBase(page, member, 'extends');
		const implemented = this.findBase(page, member, 'implements');
		const comment = this.docsOf(page, member);
		const deprecated = findTag(comment, 'deprecated') !== undefined;
		const name = escapeName(member.name);

		if (member.kind === 'constructor') {
			writer.heading(3, 'Constructor');
			this.writeSignatures(writer, member.declarations as unknown as SignatureNode[], page.name, 4, undefined, comment, page);
		} else if (member.kind === 'method') {
			writer.heading(3, strike(`${name}()${(node as ast.MethodSignatureDeclaration).postfixToken ? '?' : ''}`, deprecated));
			this.writeSignatures(writer, member.declarations.map((x) => functionOf(x) ?? x) as SignatureNode[], member.name, 4, undefined, comment);
		} else if (member.kind === 'accessor') {
			writer.heading(3, strike(name, deprecated));
			for (const accessor of [...member.declarations].sort((x, y) => Number(ast.isSetAccessorDeclaration(x)) - Number(ast.isSetAccessorDeclaration(y)))) {
				const isSetter = ast.isSetAccessorDeclaration(accessor);
				writer.heading(4, isSetter ? 'Set Signature' : 'Get Signature');
				// a comment of the property is for its getter when it has one
				this.writeSignature(writer, accessor as unknown as SignatureNode, member.name, 5,
					this.commentOf(accessor) ?? (isSetter && member.declarations.length > 1 ? undefined : comment));
			}
		} else {
			const property = node as ast.PropertyDeclaration;
			const callable = functionType(property.type ?? assertedType(property.initializer));
			const optional = property.postfixToken?.kind === ast.SyntaxKind.QuestionToken || (property as unknown as ast.ParameterDeclaration).questionToken;
			writer.heading(3, strike(`${name}${callable ? '()' : ''}${optional ? '?' : ''}`, deprecated));
			const text = ast.isParameterDeclaration(node) ? paramText(this.commentOf(node.parent), member.name, 'param') : undefined;
			writer.add(`> ${modifiersText(node, [...(optional ? ['optional'] : []), ...(isConstMember(node) ? ['readonly'] : [])])}**${name}**: ${this.typeOf(property)}${initializerText(property.initializer)}`);
			this.writeComment(writer, comment ?? (text ? { summary: text, tags: [] } : undefined), 4);
			if (callable) {
				this.writeParameters(writer, callable, comment, 4, true);
			} else {
				const members = this.objectMembers(property);
				if (members.length) {
					writer.heading(4, 'Type Declaration');
					this.writeLiterals(writer, members, 5);
				}
			}
		}

		const source = this.sourceText(page, node);
		if (source) {
			writer.add(source);
		}
		for (const [heading, base] of [['Implementation of', implemented], ['Overrides', overridden]] as const) {
			if (base) {
				writer.heading(4, heading);
				writer.add(`[${code(base.page.name)}](${this.linkTo(base.page)}).[${code(base.member.name)}](${this.linkTo(base.page)}#${base.member.anchor})`);
			}
		}
	}

	/** Writes the names of the inherited members, whose docs are only on the page of the type that declares them. */
	private writeInherited(writer: PageWriter, page: Page, own: readonly Member[]): void {
		const seen = new Set(own.map((x) => `${x.isStatic}:${x.name}`));
		let started = false;
		const start = (): void => {
			if (!started) {
				writer.heading(2, 'Inherited Members');
				started = true;
			}
		};
		for (const [base, members] of this.inheritedFrom(page.bases, 'extends')) {
			const inherited = members.filter((x) => (x.kind !== 'constructor' || page.kind === 'class') && x.kind !== 'index' && x.kind !== 'call' && !seen.has(`${x.isStatic}:${x.name}`));
			if (!inherited.length) {
				continue;
			}
			inherited.forEach((x) => seen.add(`${x.isStatic}:${x.name}`));
			start();
			const url = this.linkTo(base);
			writer.add(`From [${code(base.name)}](${url}): ` + inherited.map((x) => {
				const link = `[${code(x.name)}](${url}#${x.anchor})`;
				return findTag(x.comment, 'deprecated') ? `~~${link}~~` : link;
			}).join(', '));
		}

		const visit = (bases: readonly Base[]): void => bases.filter((x) => x.relation === 'extends').forEach((base) => {
			const members = base.aliased.filter((x) => !seen.has(`false:${x.name}`));
			if (members.length) {
				members.forEach((x) => seen.add(`false:${x.name}`));
				start();
				writer.add(`From ${this.types.write(base.node)}: ` + [...members].sort(byName).map((x) => {
					const url = this.linkOfSymbol(x);
					return url ? `[${code(x.name)}](${url})` : code(x.name);
				}).join(', '));
			}
			visit(base.bases);
		});
		visit(page.bases);
	}

	private writeSignatures(writer: PageWriter, signatures: SignatureNode[], name: string, level: number, afterFirst?: () => void,
		fallback?: DocComment, constructed?: Page): void {
		if (signatures.length === 1) {
			this.writeSignature(writer, signatures[0], name, level, fallback, afterFirst, constructed);
			return;
		}
		afterFirst?.();
		for (const signature of signatures) {
			writer.heading(level, 'Call Signature');
			this.writeSignature(writer, signature, name, level + 1, fallback, undefined, constructed);
		}
	}

	private writeSignature(writer: PageWriter, node: SignatureNode, name: string, level: number, fallback?: DocComment,
		afterTitle?: () => void, constructed?: Page): void {
		const own = this.commentOf(node);
		const comment = !hasOwnDocs(own) ? fallback ?? own :
			// the docs of the member may also have the parameters from its base type
			fallback?.summary === own!.summary ? fallback : own;
		const prefix = ast.isGetAccessorDeclaration(node) ? '**get** ' : ast.isSetAccessorDeclaration(node) ? '**set** ' : '';
		const optional = (node as unknown as ast.MethodSignatureDeclaration).postfixToken ? ['optional'] : [];
		const title = constructed ? `**new ${escapeName(constructed.name)}**` : `**${escapeName(name)}**`;
		const isClass = constructed?.kind === 'class';
		const ownParameters = constructed && isClass ? this.typeParametersOf(constructed) : '';
		const returns = constructed && isClass ? code(constructed.name) + ownParameters : this.returnType(node);
		writer.add(`> ${prefix}${modifiersText(node, optional)}${title}${ownParameters}${this.types.signature(node, (x) => this.parameterNameOf(x, node, comment))}: ${returns}`);
		afterTitle?.();
		this.writeComment(writer, comment, level, true);
		this.writeTypeParameters(writer, node.typeParameters ?? [], comment, level);
		this.writeParameters(writer, node, comment, level, false, constructed ? returns : undefined);
		this.writeTags(writer, comment, level);
	}

	private writeTypeParameters(writer: PageWriter, parameters: readonly ast.TypeParameterDeclaration[], comment: DocComment | undefined, level: number): void {
		if (!parameters.length) {
			return;
		}
		writer.heading(level, 'Type Parameters');
		for (const parameter of parameters) {
			const name = parameter.name.text;
			writer.heading(level + 1, escapeName(name));
			writer.add(code(name) + (parameter.constraint ? ` *extends* ${this.types.write(parameter.constraint)}` : '') +
				(parameter.defaultType ? ` = ${this.types.write(parameter.defaultType)}` : ''));
			this.writeText(writer, paramText(comment, name, 'typeparam', 'template', 'param'));
		}
	}

	private writeParameters(writer: PageWriter, node: SignatureNode, comment: DocComment | undefined, level: number, withTypeParameters = false, returns?: string): void {
		if (withTypeParameters) {
			this.writeTypeParameters(writer, node.typeParameters ?? [], comment, level);
		}
		this.writeParameterList(writer, node, comment, level);
		if (!ast.isSetAccessorDeclaration(node)) {
			writer.heading(level, 'Returns');
			writer.add(returns ?? this.returnType(node));
			this.writeText(writer, findTag(comment, 'returns', 'return')?.text);
			const returned = returns ? undefined : this.returnedFunction(node);
			if (returned) {
				// its type only has the names of the parameters
				this.writeParameterList(writer, returned, this.commentOf(returned), level + 1);
			}
			this.writeLiterals(writer, node.type ? literalsOf(node.type) : returns ? [] :
				this.inferredMembers(this.checker.getReturnTypeOfSignature(this.checker.getSignatureFromDeclaration(node))), level + 1);
		}
	}

	private writeParameterList(writer: PageWriter, node: SignatureNode, comment: DocComment | undefined, level: number): void {
		// the one who writes a callback needs to know what `this` is in it, though it is not an argument
		const parameters = ast.isFunctionTypeNode(node) ?
			node.parameters.filter((x) => parameterName(x) !== 'this' || (x.type && x.type.kind !== ast.SyntaxKind.VoidKeyword)) : visibleParameters(node);
		if (parameters.length) {
			writer.heading(level, 'Parameters');
			for (const parameter of parameters) {
				const name = this.parameterNameOf(parameter, node, comment);
				writer.heading(level + 1, escapeName(name) + (isOptional(parameter) ? '?' : ''));
				writer.add((parameter.dotDotDotToken ? '...' : '') + this.typeOf(parameter) + initializerText(parameter.initializer));
				this.writeText(writer, paramText(comment, name, 'param'));
				this.writeLiterals(writer, literalsOf(parameter.type), level + 2, comment, name, boundNames(parameter));
			}
		}
	}

	/** Writes the members of the object literals in a type, whose text only has them as `object`. */
	private writeLiterals(writer: PageWriter, members: readonly ast.Node[], level: number, comment?: DocComment, parameter?: string,
		boundNamesOf?: readonly string[]): void {
		for (const member of this.createMembers(members, '')) {
			const node = member.declarations[0] as ast.PropertyDeclaration;
			const signature = (functionOf(node) ?? node) as SignatureNode;
			const callable = member.kind === 'method' ? signature : member.kind === 'property' ? functionType(node.type ?? assertedType(node.initializer)) : undefined;
			writer.heading(level, strike(`${escapeName(member.name)}${callable ? '()' : ''}${node.postfixToken ? '?' : ''}`, findTag(member.comment, 'deprecated') !== undefined));
			writer.add(member.kind === 'method' ? this.types.signature(signature) + `: ${this.returnType(signature)}` : this.typeOf(node));
			this.writeComment(writer, member.comment, level + 1);
			this.writeText(writer, parameter && (paramText(comment, `${parameter}.${member.name}`, 'param') ??
				(boundNamesOf?.includes(member.name) ? paramText(comment, member.name, 'param') : undefined)));
			if (callable) {
				this.writeParameters(writer, callable, member.comment, level + 1, true);
				continue;
			}
			this.writeLiterals(writer, member.kind === 'property' ? this.objectMembers(node) : [], level + 1, comment, parameter && `${parameter}.${member.name}`);
		}
	}

	/** The name of a parameter. One that is destructured has the name in the comment. */
	private parameterNameOf(parameter: ast.ParameterDeclaration, node: SignatureNode, comment: DocComment | undefined): string {
		const name = parameterName(parameter);
		if (ast.isIdentifier(parameter.name)) {
			return name;
		}
		// the comment may also have the names that it is destructured to
		const names = [...visibleParameters(node).map(parameterName), ...boundNames(parameter)];
		const unused = (comment?.tags ?? []).filter((x) => x.name.toLowerCase() === 'param' && x.param && !x.param.includes('.') && !names.includes(x.param));
		return unused[0]?.param ?? name;
	}

	/** Writes the text of a comment, and its tags, unless these are written after the parameters. */
	private writeComment(writer: PageWriter, comment: DocComment | undefined, level: number, withoutTags = false): void {
		if (!comment) {
			return;
		}
		const labels = comment.tags.filter((x) => LABEL_TAGS.has(x.name.toLowerCase()));
		writer.add(labels.map((x) => `**${code(titleOf(x.name))}**`).join(' '));
		this.writeText(writer, comment.summary);
		if (!withoutTags) {
			this.writeTags(writer, comment, level);
		}
	}

	private writeTags(writer: PageWriter, comment: DocComment | undefined, level: number): void {
		const headings = new Set<string>();
		for (const tag of comment?.tags ?? []) {
			const name = tag.name.toLowerCase();
			if (PLACED_TAGS.has(name)) {
				continue;
			}
			if (LABEL_TAGS.has(name)) {
				this.writeText(writer, tag.text);
				continue;
			}
			if (headings.has(name)) {
				continue;
			}
			// the tags with the same name are under one heading
			headings.add(name);
			const texts = comment!.tags.filter((x) => x.name.toLowerCase() === name).map((x) => x.text);
			writer.heading(level, name === 'default' || name === 'defaultvalue' ? 'Default' :
				name === 'example' && texts.length > 1 ? 'Examples' : titleOf(tag.name));
			for (const text of texts) {
				// an example may have template strings, or be written as inline code
				const isCode = text !== '' && (name === 'example' ? !/^\s*(```|~~~)/m.test(text) :
					(name === 'default' || name === 'defaultvalue') && !text.includes('`'));
				this.writeText(writer, isCode ? `\`\`\`ts\n${text.replace(/^`([^`]*)`$/, '$1')}\n\`\`\`` : text);
			}
		}
	}

	private writeText(writer: PageWriter, text: string | undefined): void {
		writer.add(text && replaceInlineLinks(text, (target, label) => this.resolveLink(target, label)));
	}

	private writeSource(writer: PageWriter, page: Page): void {
		writer.add(this.sourceLine(page.declarations[0]));
	}

	/** The source of the first member that is in another file than the type, e.g. of an interface that is declared in more than one file. */
	private sourceText(page: Page, node: ast.Node): string | undefined {
		const line = this.sourceLine(node);
		if (!line || node.getSourceFile() === page.declarations[0].getSourceFile() || this.sources.has(line)) {
			return undefined;
		}
		this.sources.add(line);
		return line;
	}

	private sourceLine(node: ast.Node): string | undefined {
		const fileName = node.getSourceFile().fileName.replaceAll('\\', '/');
		const relative = path.posix.relative(this.options.baseDir.replaceAll('\\', '/'), fileName);
		if (relative.includes('node_modules/')) {
			return undefined;
		}
		const url = this.options.getSourceUrl?.(fileName);
		return `Defined in: ${url ? `[${escapeName(relative)}](${url})` : escapeName(relative)}`;
	}

	// ---- types -----------------------------------------------------------------

	/** Writes the type of a variable, property or parameter, which the checker infers when it is not written. */
	private typeOf(node: ast.Node & { type?: ast.TypeNode; initializer?: ast.Node }): string {
		const optional = (node as unknown as ast.ParameterDeclaration).questionToken ?? (node as unknown as ast.PropertyDeclaration).postfixToken;
		const write = (type: ast.TypeNode, created: boolean): string => {
			const types = optional ? withoutUndefined(type) : [type];
			// the whole type, unless a part is left out, as its parts may need parentheses
			return types.length === 1 ? this.types.writeOutline(types[0], created) :
				ast.isUnionTypeNode(type) && types.length < type.types.length ? this.types.writeUnion(types, created) : this.types.writeOutline(type, created);
		};
		const written = node.type ?? assertedType(node.initializer);
		if (written) {
			return write(written, false);
		}
		const value = withoutAssertion(node.initializer);
		if (value && ast.isObjectLiteralExpression(value) && value.properties.length) {
			return '`object`';
		}
		this.location = node;
		const type = this.checker.getTypeAtLocation((node as { name?: ast.Node }).name ?? node);
		if (this.inferredMembers(type).length) {
			return '`object`';
		}
		const created = this.checker.typeToTypeNode(type, node, TYPE_FLAGS);
		return created ? write(created, true) : '`any`';
	}

	private returnType(node: SignatureNode): string {
		if (node.type) {
			return this.types.writeOutline(node.type);
		}
		if (ast.isSetAccessorDeclaration(node)) {
			return '`void`';
		}
		const type = this.checker.getReturnTypeOfSignature(this.checker.getSignatureFromDeclaration(node));
		if (this.inferredMembers(type).length) {
			return '`object`';
		}
		this.location = node;
		const created = this.checker.typeToTypeNode(type, node, TYPE_FLAGS);
		return created ? this.types.write(created, true) : '`any`';
	}

	/** The function that a function returns, unless it has a named type. */
	private returnedFunction(node: SignatureNode): SignatureNode | undefined {
		if (node.type) {
			return functionType(node.type);
		}
		const type = this.checker.getReturnTypeOfSignature(this.checker.getSignatureFromDeclaration(node));
		if (type.getAliasSymbol() || this.checker.getPropertiesOfType(type).length) {
			return undefined;
		}
		const signatures = this.checker.getSignaturesOfType(type, SignatureKind.Call);
		const declaration = signatures.length === 1 ? signatures[0].declaration?.resolve(this.project) as SignatureNode | undefined : undefined;
		return declaration && !this.isExternal(declaration) ? declaration : undefined;
	}

	/** The members of the object that a property is, whose type is only written as `object`. */
	private objectMembers(node: ast.PropertyDeclaration): readonly ast.Node[] {
		const written = node.type ?? assertedType(node.initializer);
		if (written) {
			return literalsOf(written);
		}
		const own = literalMembers(node);
		return own.length ? own : this.inferredMembers(this.checker.getTypeAtLocation(node.name));
	}

	/** The members of an inferred type that is an object in the source, e.g. one that a function returns. */
	private inferredMembers(type: Type): readonly ast.Node[] {
		const node = type.getSymbol()?.declarations[0]?.resolve(this.project) as ast.Node | undefined;
		return node && ast.isObjectLiteralExpression(node) && !this.isExternal(node) ? node.properties as readonly ast.Node[] : [];
	}

	private typeParametersOf(page: Page): string {
		const parameters = (page.declarations[0] as ast.ClassDeclaration).typeParameters;
		return parameters?.length ? `\\<${parameters.map((x) => code(x.name.text)).join(', ')}\\>` : '';
	}

	/** The function type of an alias or a variable. */
	private callableType(page: Page): SignatureNode | undefined {
		const type = page.kind === 'alias' || page.kind === 'variable' ? (page.declarations[0] as { type?: ast.TypeNode }).type : undefined;
		return functionType(type);
	}

	/** The signatures of the function that is the value of a variable, e.g. of `const a = b`. */
	private aliasedSignatures(page: Page): SignatureNode[] {
		const node = page.declarations[0] as ast.VariableDeclaration;
		if (page.kind !== 'variable' || (node.type && !ast.isTypeQueryNode(node.type)) || (!node.type && !node.initializer)) {
			return [];
		}
		const type = this.checker.getTypeAtLocation(node.name);
		if (this.checker.getPropertiesOfType(type).length) {
			return [];
		}
		return this.checker.getSignaturesOfType(type, SignatureKind.Call)
			.map((x) => x.declaration?.resolve(this.project) as SignatureNode | undefined).filter((x) => x !== undefined);
	}

	// ---- comments --------------------------------------------------------------

	private commentOf(node: ast.Node): DocComment | undefined {
		const declaration = (ast.isArrowFunction(node) || ast.isFunctionExpression(node)) && ast.isVariableDeclaration(node.parent) ? node.parent : node;
		const owner = ast.isVariableDeclaration(declaration) ? declaration.parent.parent : declaration;
		const source = owner.jsDoc?.[owner.jsDoc.length - 1];
		if (!source) {
			return undefined;
		}
		// its position includes the other comments before it
		const text = owner.getSourceFile().text.slice(source.pos, source.end);
		return parseComment(text.match(/\/\*\*[\s\S]*?\*\//g)?.pop() ?? text);
	}

	/** The comment with `@packageDocumentation` at the top of the entry file. */
	private packageComment(file: ast.SourceFile): DocComment | undefined {
		for (const match of file.text.matchAll(/\/\*\*[\s\S]*?\*\//g)) {
			const comment = parseComment(match[0]);
			if (findTag(comment, 'packagedocumentation')) {
				return comment;
			}
		}
		return undefined;
	}

	private isDeprecated(page: Page): boolean {
		return page.declarations.some((x) => findTag(this.commentOf(x), 'deprecated'));
	}

	/** Writes a link of a comment, whose target is a URL, or a name as the code at the comment sees it. */
	private resolveLink(target: string, label: string | undefined): string {
		if (/^https?:/.test(target)) {
			return `[${label ?? target}](${target})`;
		}

		const text = escapeName(label ?? target);
		const names = target.replace(/\(\)$/, '').split(/[.#]/);
		const ofMember = (page: Page, name: string): string | undefined => {
			const candidates: Array<[Page, Member[]]> = [[page, this.allMembers(page)], ...this.inheritedFrom(page.bases)];
			for (const [owner, members] of candidates) {
				const member = members.find((x) => x.name === name);
				if (member) {
					return `${owner === this.current ? '' : this.linkTo(owner)}#${member.anchor}`;
				}
			}
			// the members of a variable are in its type
			const node = page.declarations[0];
			return ast.isVariableDeclaration(node) ? this.linkOfSymbol(this.checker.getTypeAtLocation(node.name).getProperty(name)) : undefined;
		};

		let url = names.length === 1 ? ofMember(this.current, names[0]) : undefined;
		if (!url && names.length > 1) {
			// a member of a namespace, which may have the same name with a type
			const symbol = this.checker.resolveName(names[0], ANY_MEANING, this.current.declarations[0]);
			const namespaces = symbol ? this.declarationsOf(symbol).map((x) => this.pageOf.get(x)) : [];
			let page = namespaces.find((x) => x?.kind === 'namespace') ?? this.pages.find((x) => x.kind === 'namespace' && x.name === names[0]);
			let index = 1;
			for (let child = page; child && index < names.length; index += child ? 1 : 0) {
				child = page?.children.find((x) => x.name === names[index] && (x.kind !== 'namespace' || index < names.length - 1)) ??
					page?.children.find((x) => x.name === names[index]);
				page = child ?? page;
			}
			if (page && index > 1) {
				url = index < names.length ? ofMember(page, names[index]) ?? this.linkTo(page) : this.linkTo(page);
			}
		}
		if (!url) {
			const symbol = this.checker.resolveName(names[0], ANY_MEANING, this.current.declarations[0]);
			const page = (symbol && this.pageOfSymbol(symbol)) ?? this.pagesByName.get(names[0]);
			url = page && (names.length > 1 ? ofMember(page, names[1]) ?? this.linkTo(page) : this.linkTo(page));
		}
		if (!url) {
			const symbol = this.checker.resolveName(names[0], ANY_MEANING, this.current.declarations[0]);
			// a type of the browser or another package has no page
			if (!symbol || !this.declarationsOf(symbol).some((x) => this.isExternal(x))) {
				this.warn(`${this.current.path}: can't find the target of the link to "${target}"`);
			}
			return text;
		}
		return `[${text}](${url})`;
	}

	private warn(message: string): void {
		if (!this.warnings.has(message)) {
			this.warnings.add(message);
			this.options.onWarning?.(message);
		}
	}

	// ---- symbols and links -----------------------------------------------------

	private symbolAt(node: ast.Node): Symbol | undefined {
		if (!this.symbols.has(node)) {
			const symbol = this.checker.getSymbolAtLocation(node);
			this.symbols.set(node, symbol && this.resolveAlias(symbol));
		}
		return this.symbols.get(node);
	}

	private resolveAlias(symbol: Symbol): Symbol {
		if (symbol.flags & SymbolFlags.Alias) {
			const target = this.checker.getAliasedSymbol(symbol);
			return this.checker.isUnknownSymbol(target) ? symbol : target;
		}
		return symbol;
	}

	private declarationsOf(symbol: Symbol): ast.Node[] {
		return this.resolveAlias(symbol).declarations.map((x) => x.resolve(this.project)).filter((x) => x !== undefined) as ast.Node[];
	}

	private pageOfSymbol(symbol: Symbol): Page | undefined {
		const pages = this.declarationsOf(symbol).map((x) => this.pageOf.get(x)).filter((x) => x !== undefined);
		// a type may have the same name with a variable or function
		return pages.find((x) => isTypeKind(x.kind)) ?? pages[0];
	}

	private linkOfSymbol(symbol: Symbol | undefined): string | undefined {
		const page = symbol && this.pageOfSymbol(symbol);
		if (page) {
			return page === this.current ? undefined : this.linkTo(page);
		}
		const member = symbol && this.declarationsOf(symbol).map((x) => this.memberOf.get(x)).find((x) => x !== undefined);
		return member && `${member.page === this.current ? '' : this.linkTo(member.page)}#${member.member.anchor}`;
	}

	private linkTo(page: Page): string {
		return path.posix.relative(path.posix.dirname(this.current.path), page.path) || path.posix.basename(page.path);
	}

	private breadcrumb(page: Page): string {
		const parents: string[] = [];
		for (let parent = page.parent; parent; parent = parent.parent) {
			parents.unshift(`[${parent.name}](${this.linkTo(parent)})`);
		}
		return [...parents, escapeName(page.name)].join(' / ');
	}

	private isExternal(node: ast.Node): boolean {
		const file = node.getSourceFile();
		return this.program.isSourceFileDefaultLibrary(file) || /[\\/]node_modules[\\/]/.test(file.fileName);
	}
}

type Generator2<T> = globalThis.Generator<T, void, undefined>;

const TYPE_FLAGS = 1 /* NoTruncation */ | (1 << 3) /* UseStructuralFallback */ | (1 << 14) /* UseAliasDefinedOutsideCurrentScope */;

/** The names that a parameter is destructured to. */
function boundNames(node: ast.ParameterDeclaration): string[] {
	return ast.isObjectBindingPattern(node.name) ? node.name.elements.map((x) => propertyName((x.propertyName ?? x.name) as ast.Node)) : [];
}

/** Only the docs of the parameters and the result in a comment, whose other parts are already written. */
function paramsOf(comment: DocComment | undefined): DocComment | undefined {
	return comment && { summary: '', tags: comment.tags.filter((x) => x.param || ['returns', 'return'].includes(x.name.toLowerCase())) };
}

/** Whether a comment is used instead of the one of the base type. One with `@inheritdoc` may also have its own text. */
function hasOwnDocs(comment: DocComment | undefined): boolean {
	return !!comment && (comment.summary !== '' || !findTag(comment, 'inheritdoc'));
}

function isTypeKind(kind: PageKind): boolean {
	return kind === 'class' || kind === 'interface' || kind === 'alias' || kind === 'enum';
}

function byName(x: { name: string }, y: { name: string }): number {
	return x.name.localeCompare(y.name, 'en') || (x.name < y.name ? -1 : x.name > y.name ? 1 : 0);
}

function memberKey(member: Member): string {
	return `${member.isStatic}:${member.kind === 'accessor' ? 'property' : member.kind}:${member.name}`;
}

/** Gives the members the anchors of their headings, with a number for the ones that are the same. */
function setAnchors(members: readonly Member[]): void {
	const counts = new Map<string, number>();
	for (const [kind] of MEMBER_GROUPS) {
		for (const member of members.filter((x) => x.kind === kind)) {
			const base = slug(member.name);
			const count = counts.get(base) ?? 0;
			counts.set(base, count + 1);
			member.anchor = count ? `${base}-${count}` : base;
		}
	}
}

/** The comment that a member has in a base type without a page. */
function hiddenComment(bases: readonly Base[], member: Member): DocComment | undefined {
	for (const base of bases) {
		const comment = base.members.find((x) => memberKey(x) === memberKey(member))?.comment ?? hiddenComment(base.bases, member);
		if (comment) {
			return comment;
		}
	}
	return undefined;
}

/** The name in an extends or implements clause, whose types are type references for the interfaces. */
function heritageName(type: ast.Node): ast.Node {
	return ast.isTypeReferenceNode(type) ? type.typeName : ast.isExpressionWithTypeArguments(type) ? type.expression : type;
}

/** The members of the object that a type alias or variable is. */
function literalMembers(node: ast.Node): readonly ast.Node[] {
	const { type, initializer } = node as { type?: ast.TypeNode; initializer?: ast.Node };
	if (type) {
		return ast.isTypeLiteralNode(type) ? type.members : literalsOf(type);
	}
	const value = withoutAssertion(initializer);
	return value && ast.isObjectLiteralExpression(value) ? value.properties as readonly ast.Node[] : [];
}

function literalsOf(type: ast.TypeNode | undefined): readonly ast.Node[] {
	return typeLiterals(type).flatMap((x) => [...x.members] as ast.Node[]);
}

/** The expression before `as const` or `satisfies`. */
function withoutAssertion(node: ast.Node | undefined): ast.Node | undefined {
	return node && (ast.isSatisfiesExpression(node) || (ast.isAsExpression(node) && isConstAssertion(node))) ? withoutAssertion(node.expression) : node;
}

/** Whether it is a member of an object with `as const`. */
function isConstMember(node: ast.Node): boolean {
	const owner = node.parent as ast.Node | undefined;
	return !!owner && ast.isObjectLiteralExpression(owner) && ast.isAsExpression(owner.parent) && isConstAssertion(owner.parent);
}

function isConstAssertion(node: ast.AsExpression): boolean {
	return ast.isTypeReferenceNode(node.type) && entityText(node.type.typeName) === 'const';
}

/** The type that a value without a written type is asserted to have, e.g. of `null as string`. */
function assertedType(node: ast.Node | undefined): ast.TypeNode | undefined {
	return node && ((ast.isAsExpression(node) && !isConstAssertion(node)) || ast.isTypeAssertion(node)) ? node.type : undefined;
}

function pageKind(node: ast.Node): PageKind | undefined {
	return ast.isClassDeclaration(node) ? 'class' :
		ast.isInterfaceDeclaration(node) ? 'interface' :
			ast.isEnumDeclaration(node) ? 'enum' :
				ast.isTypeAliasDeclaration(node) ? 'alias' :
					ast.isFunctionDeclaration(node) ? 'function' :
						ast.isVariableDeclaration(node) ? (functionOf(node) ? 'function' : 'variable') :
							ast.isModuleDeclaration(node) || ast.isSourceFile(node) ? 'namespace' : undefined;
}

function functionType(type: ast.TypeNode | undefined): SignatureNode | undefined {
	return !type ? undefined : ast.isParenthesizedTypeNode(type) ? functionType(type.type) :
		ast.isFunctionTypeNode(type) || ast.isConstructorTypeNode(type) ? type as unknown as SignatureNode : undefined;
}

/** The function that a constant or property without a written type has as its value. */
function functionOf(node: ast.Node): SignatureNode | undefined {
	const value = ast.isPropertyAssignment(node) || ((ast.isVariableDeclaration(node) || ast.isPropertyDeclaration(node)) && !node.type) ? node.initializer : undefined;
	return value && (ast.isArrowFunction(value) || ast.isFunctionExpression(value)) ? value as unknown as SignatureNode : undefined;
}

/** Leaves out the implementation of a function with overloads, which its callers don't see. */
function withoutImplementation(nodes: ast.Node[]): ast.Node[] {
	const signatures = nodes.filter((x) => !(x as { body?: ast.Node }).body);
	return nodes.length > 1 && signatures.length && !nodes.some((x) => ast.isGetAccessorDeclaration(x) || ast.isSetAccessorDeclaration(x)) ? signatures : nodes;
}

function modifiersText(node: ast.Node, first: string[]): string {
	const names = [...first];
	for (const [kind, name] of [
		[ast.SyntaxKind.AbstractKeyword, 'abstract'], [ast.SyntaxKind.ProtectedKeyword, 'protected'],
		[ast.SyntaxKind.ReadonlyKeyword, 'readonly'], [ast.SyntaxKind.StaticKeyword, 'static'],
	] as const) {
		if (hasModifier(node, kind)) {
			names.push(name);
		}
	}
	return names.map((x) => `${code(x)} `).join('');
}

/** Writes the value of a variable, property or parameter, when it is simple enough to tell something. */
function initializerText(node: ast.Node | undefined): string {
	if (!node) {
		return '';
	}
	if (ast.isObjectLiteralExpression(node)) {
		return node.properties.length ? '' : ` = ${code('{}')}`;
	}
	const text = node.getText();
	// the ones that create something only tell what the type does
	const isSimple = ast.isLiteralExpression(node) || ast.isIdentifier(node) || ast.isPropertyAccessExpression(node) || ast.isPrefixUnaryExpression(node) ||
		text === 'true' || text === 'false' || text === 'null' || text === '[]';
	return isSimple && text.length <= 60 && !text.includes('\n') ? ` = ${code(text)}` : '';
}

function strike(text: string, deprecated: boolean): string {
	return deprecated ? `~~${text}~~` : text;
}

/** The heading of a tag, e.g. `Type Param` for `typeParam`. */
function titleOf(tag: string): string {
	return tag.charAt(0).toUpperCase() + tag.slice(1).replace(/([a-z])([A-Z])/g, '$1 $2');
}
