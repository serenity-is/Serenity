import * as ast from 'typescript/ast';

import { code } from './markdown';

export interface TypeLinks {
	/** Gets the link of the type that a name in the source stands for. */
	ofNode(name: ast.Node): string | undefined;
	/** Gets the link of a name in a node that the checker created, e.g. `Kind.First`, which has no place in the source. */
	ofName(name: string): string | undefined;
}

/** Writes type nodes as Markdown, with links to the types that are in the docs. */
export class TypeWriter {
	constructor(private readonly links: TypeLinks) {
	}

	/** Writes a type whose object literals are described after it, which are only written as `object`. */
	writeOutline(node: ast.TypeNode, created = false): string {
		if (ast.isParenthesizedTypeNode(node)) {
			return this.writeOutline(node.type, created);
		}
		if (ast.isTypeLiteralNode(node) && typeLiterals(node).length) {
			return '`object`';
		}
		if (ast.isArrayTypeNode(node) && typeLiterals(node).length) {
			return `${this.writeOutline(node.elementType, created)}[]`;
		}
		if (ast.isUnionTypeNode(node) && typeLiterals(node).length) {
			return node.types.map((x) => typeLiterals(x).length ? this.writeOutline(x, created) :
				this.writeWrapped(x, created, ast.isFunctionTypeNode(x))).join(' \\| ');
		}
		if (ast.isIntersectionTypeNode(node) && typeLiterals(node).length) {
			return node.types.map((x) => typeLiterals(x).length ? this.writeOutline(x, created) :
				this.writeWrapped(x, created, ast.isUnionTypeNode(x) || ast.isFunctionTypeNode(x))).join(' & ');
		}
		return this.write(node, created);
	}

	write(node: ast.TypeNode, created = false): string {
		const write = (child: ast.Node): string => this.write(child as ast.TypeNode, created);

		if (ast.isParenthesizedTypeNode(node)) {
			return this.writeWrapped(node.type, created, needsParentheses(node));
		}
		if (ast.isTypeReferenceNode(node)) {
			return this.reference(node.typeName, created) + this.typeArguments(node.typeArguments, created);
		}
		if (ast.isExpressionWithTypeArguments(node)) {
			return this.reference(node.expression, created) + this.typeArguments(node.typeArguments, created);
		}
		if (ast.isImportTypeNode(node)) {
			const name = node.qualifier ? entityText(node.qualifier) : 'import';
			const last = name.split('.').pop()!;
			return linked(last, this.links.ofName(name)) + this.typeArguments(node.typeArguments, created);
		}
		if (ast.isTypeQueryNode(node)) {
			return `*typeof* ${ast.isImportTypeNode(node.exprName) ? write(node.exprName) : this.reference(node.exprName, created)}`;
		}
		if (ast.isUnionTypeNode(node)) {
			return this.writeUnion(node.types, created);
		}
		if (ast.isIntersectionTypeNode(node)) {
			return node.types.map((x) => this.writeWrapped(x, created, ast.isUnionTypeNode(x) || ast.isFunctionTypeNode(x))).join(' & ');
		}
		if (ast.isArrayTypeNode(node)) {
			return `${this.writeWrapped(node.elementType, created, isCompound(node.elementType))}[]`;
		}
		if (ast.isTupleTypeNode(node)) {
			return `\\[${node.elements.map(write).join(', ')}\\]`;
		}
		if (ast.isNamedTupleMember(node)) {
			return `${node.dotDotDotToken ? '...' : ''}${code(entityText(node.name) + (node.questionToken ? '?' : ''))}: ${write(node.type)}`;
		}
		if (ast.isRestTypeNode(node)) {
			return `...${write(node.type)}`;
		}
		if (ast.isOptionalTypeNode(node)) {
			return `${write(node.type)}?`;
		}
		if (ast.isTypeOperatorNode(node)) {
			const operator = node.operator === ast.SyntaxKind.KeyOfKeyword ? 'keyof' :
				node.operator === ast.SyntaxKind.UniqueKeyword ? 'unique' : 'readonly';
			return `${operator} ${this.writeWrapped(node.type, created, isCompound(node.type))}`;
		}
		if (ast.isIndexedAccessTypeNode(node)) {
			return `${write(node.objectType)}\\[${write(node.indexType)}\\]`;
		}
		if (ast.isConditionalTypeNode(node)) {
			return `${write(node.checkType)} *extends* ${write(node.extendsType)} ? ${write(node.trueType)} : ${write(node.falseType)}`;
		}
		if (ast.isInferTypeNode(node)) {
			const { name, constraint } = node.typeParameter;
			return `*infer* ${code(name.text)}${constraint ? ` *extends* ${write(constraint)}` : ''}`;
		}
		if (ast.isMappedTypeNode(node)) {
			const { name, constraint } = node.typeParameter;
			return `\\{${modifier(node.readonlyToken, 'readonly ')} \\[${code(name.text)} in ${constraint ? write(constraint) : ''}` +
				`${node.nameType ? ` as ${write(node.nameType)}` : ''}\\]${modifier(node.questionToken, '?')}: ${node.type ? write(node.type) : '`any`'} \\}`;
		}
		if (ast.isFunctionTypeNode(node) || ast.isConstructorTypeNode(node)) {
			return `${ast.isConstructorTypeNode(node) ? 'new ' : ''}${this.signature(node)} => ${node.type ? write(node.type) : '`any`'}`;
		}
		if (ast.isTypeLiteralNode(node)) {
			return this.literal(node, created);
		}
		if (ast.isTypePredicateNode(node)) {
			return `${node.assertsModifier ? '`asserts` ' : ''}${code(entityText(node.parameterName))}${node.type ? ` is ${write(node.type)}` : ''}`;
		}
		if (ast.isTemplateLiteralTypeNode(node)) {
			return `\`\` \`${node.head.text}${node.templateSpans.map((x) => `\${${plain(write(x.type))}}${x.literal.text}`).join('')}\` \`\``;
		}
		if (ast.isLiteralTypeNode(node)) {
			return code(literalText(node.literal));
		}
		if (ast.isThisTypeNode(node)) {
			return '`this`';
		}
		const keyword = KEYWORDS.get(node.kind);
		if (keyword) {
			return code(keyword);
		}
		return code(created ? 'unknown' : node.getText().replace(/\s+/g, ' '));
	}

	writeUnion(types: readonly ast.TypeNode[], created = false): string {
		return types.map((x) => this.writeWrapped(x, created, ast.isFunctionTypeNode(x))).join(' \\| ');
	}

	/** Writes the type parameters and parameters, e.g. `<T>(value, options?)`. */
	signature(node: SignatureNode, nameOf = parameterName): string {
		const typeParameters = node.typeParameters?.length ?
			`\\<${node.typeParameters.map((x) => code(x.name.text)).join(', ')}\\>` : '';
		const parameters = visibleParameters(node).map((x) => (x.dotDotDotToken ? '...' : '') + code(nameOf(x) + (isOptional(x) ? '?' : '')));
		return `${typeParameters}(${parameters.join(', ')})`;
	}

	private literal(node: ast.TypeLiteralNode, created: boolean): string {
		const members = node.members.map((member) => {
			if (ast.isIndexSignatureDeclaration(member)) {
				const key = member.parameters[0];
				return `\\[${code(parameterName(key))}: ${key.type ? this.write(key.type, created) : '`any`'}\\]: ${this.write(member.type!, created)};`;
			}
			if (ast.isPropertySignatureDeclaration(member)) {
				const name = propertyName(member.name) + (member.postfixToken ? '?' : '');
				return `${hasModifier(member, ast.SyntaxKind.ReadonlyKeyword) ? '`readonly` ' : ''}${code(name)}: ${member.type ? this.write(member.type, created) : '`any`'};`;
			}
			if (ast.isMethodSignatureDeclaration(member)) {
				return `${code(propertyName(member.name))}${this.signature(member)}: ${member.type ? this.write(member.type, created) : '`any`'};`;
			}
			if (ast.isCallSignatureDeclaration(member) || ast.isConstructSignatureDeclaration(member)) {
				return `${ast.isConstructSignatureDeclaration(member) ? 'new ' : ''}${this.signature(member)}: ${member.type ? this.write(member.type, created) : '`any`'};`;
			}
			return '';
		});
		return `\\{ ${members.map((x) => `${x} `).join('')}\\}`;
	}

	private writeWrapped(node: ast.TypeNode, created: boolean, wrap: boolean): string {
		const text = this.write(node, created);
		return wrap ? `(${text})` : text;
	}

	private reference(name: ast.Node, created: boolean): string {
		const text = entityText(name);
		return linked(text, created ? this.links.ofName(text) : this.links.ofNode(name));
	}

	private typeArguments(args: readonly ast.TypeNode[] | undefined, created: boolean): string {
		return args?.length ? `\\<${args.map((x) => this.write(x, created)).join(', ')}\\>` : '';
	}
}

export type SignatureNode = ast.Node & {
	readonly typeParameters?: readonly ast.TypeParameterDeclaration[];
	readonly parameters: readonly ast.ParameterDeclaration[];
	readonly type?: ast.TypeNode;
};

const KEYWORDS = new Map<ast.SyntaxKind, string>([
	[ast.SyntaxKind.AnyKeyword, 'any'],
	[ast.SyntaxKind.UnknownKeyword, 'unknown'],
	[ast.SyntaxKind.NumberKeyword, 'number'],
	[ast.SyntaxKind.BigIntKeyword, 'bigint'],
	[ast.SyntaxKind.ObjectKeyword, 'object'],
	[ast.SyntaxKind.BooleanKeyword, 'boolean'],
	[ast.SyntaxKind.StringKeyword, 'string'],
	[ast.SyntaxKind.SymbolKeyword, 'symbol'],
	[ast.SyntaxKind.VoidKeyword, 'void'],
	[ast.SyntaxKind.UndefinedKeyword, 'undefined'],
	[ast.SyntaxKind.NeverKeyword, 'never'],
	[ast.SyntaxKind.NullKeyword, 'null'],
]);

/** The object literals with only named members that a type consists of, by itself, in an array, or with other types. */
export function typeLiterals(node: ast.TypeNode | undefined): ast.TypeLiteralNode[] {
	return !node ? [] : ast.isParenthesizedTypeNode(node) ? typeLiterals(node.type) :
		ast.isTypeLiteralNode(node) ? (node.members.length && node.members.every((x) => ast.isPropertySignatureDeclaration(x) || ast.isMethodSignatureDeclaration(x)) ? [node] : []) :
			ast.isArrayTypeNode(node) ? typeLiterals(node.elementType) :
				ast.isIntersectionTypeNode(node) ? node.types.flatMap(typeLiterals) :
					ast.isUnionTypeNode(node) ? unionLiterals(node) : [];
}

/** The members of more than one object in a union can't be told apart in a list, so these stay in the type. */
function unionLiterals(node: ast.UnionTypeNode): ast.TypeLiteralNode[] {
	const types = node.types.map(typeLiterals).filter((x) => x.length);
	return types.length === 1 ? types[0] : [];
}

/** The types of a type without `undefined`, for a member or parameter that is written as optional. */
export function withoutUndefined(node: ast.TypeNode): readonly ast.TypeNode[] {
	return ast.isUnionTypeNode(node) ? node.types.filter((x) => x.kind !== ast.SyntaxKind.UndefinedKeyword) : [node];
}

function linked(text: string, url: string | undefined): string {
	return url ? `[${code(text)}](${url})` : code(text);
}

/** The text of a written type without its links and escapes. */
function plain(text: string): string {
	return text.replace(/\]\([^)]*\)/g, '').replace(/[`[\\]/g, '');
}

function isCompound(node: ast.TypeNode): boolean {
	return ast.isUnionTypeNode(node) || ast.isIntersectionTypeNode(node) || ast.isFunctionTypeNode(node) ||
		ast.isConditionalTypeNode(node) || ast.isTypeOperatorNode(node);
}

/** Whether the parentheses in the source change the meaning. */
function needsParentheses(node: ast.ParenthesizedTypeNode): boolean {
	const parent = node.parent as ast.Node | undefined;
	return !!parent && isCompound(node.type) && (ast.isUnionTypeNode(parent) ? !ast.isUnionTypeNode(node.type) :
		ast.isArrayTypeNode(parent) || ast.isIntersectionTypeNode(parent) || ast.isTypeOperatorNode(parent));
}

function modifier(token: ast.Node | undefined, text: string): string {
	return !token ? '' : token.kind === ast.SyntaxKind.MinusToken ? `-${text}` : text;
}

export function entityText(node: ast.Node): string {
	if (ast.isQualifiedName(node)) {
		return `${entityText(node.left)}.${node.right.text}`;
	}
	if (ast.isPropertyAccessExpression(node)) {
		return `${entityText(node.expression)}.${entityText(node.name)}`;
	}
	return (node as { text?: string }).text ?? (node.kind === ast.SyntaxKind.ThisKeyword || ast.isThisTypeNode(node) ? 'this' : node.getText());
}

function literalText(node: ast.Node): string {
	if (ast.isStringLiteral(node) || ast.isNoSubstitutionTemplateLiteral(node)) {
		return JSON.stringify(node.text);
	}
	if (ast.isPrefixUnaryExpression(node)) {
		return `-${literalText(node.operand)}`;
	}
	switch (node.kind) {
		case ast.SyntaxKind.TrueKeyword: return 'true';
		case ast.SyntaxKind.FalseKeyword: return 'false';
		case ast.SyntaxKind.NullKeyword: return 'null';
	}
	return (node as { text?: string }).text ?? node.getText();
}

export function propertyName(name: ast.Node | undefined): string {
	if (!name) {
		return 'default';
	}
	if (ast.isComputedPropertyName(name)) {
		return `[${entityText(name.expression)}]`;
	}
	return entityText(name);
}

export function parameterName(node: ast.ParameterDeclaration): string {
	return ast.isIdentifier(node.name) ? node.name.text : '__namedParameters';
}

/** The parameters without `this`, which a caller doesn't pass. */
export function visibleParameters(node: SignatureNode): readonly ast.ParameterDeclaration[] {
	return node.parameters.filter((x) => !(ast.isIdentifier(x.name) && x.name.text === 'this'));
}

export function isOptional(node: ast.ParameterDeclaration): boolean {
	return !!node.questionToken || !!node.initializer;
}

export function hasModifier(node: ast.Node, kind: ast.SyntaxKind): boolean {
	return !!(node as { modifiers?: readonly ast.Node[] }).modifiers?.some((x) => x.kind === kind);
}
