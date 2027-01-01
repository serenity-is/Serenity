/** A block tag of a comment, e.g. `@returns The result`. */
export interface CommentTag {
	/** The name without the `@`, in the letter case it is written. */
	name: string;
	/** The name of the parameter or type parameter, for the tags that have one. */
	param?: string;
	text: string;
}

export interface DocComment {
	summary: string;
	tags: CommentTag[];
}

/** Tags with a name after them, which are written next to that parameter. */
const PARAM_TAGS = new Set(['param', 'typeparam', 'template', 'property']);

const TYPED_TAGS = new Set(['returns', 'return', 'throws', 'exception']);

/** Tags that may come after a text in the same line, e.g. in a comment with a single line. */
const INLINE_TAGS = /(^|[^\s{`*/])([ \t]+)(?=@(?:param|typeParam|template|returns?|throws|see|default|defaultValue|deprecated|example|remarks|internal|experimental|inheritdoc)\b)/gi;

/** Moves the tags that are after a text to their own line, other than the ones in code. */
function splitInlineTags(source: string): string {
	return source
		.split(/(^[ \t*]*```[\s\S]*?^[ \t*]*```|`[^`\n]*`)/m)
		.map((part, index) => index % 2 ? part :
			// a tag right after a code span is also after a text
			(index && /^[ \t]+@/.test(part) ? part.replace(/^[ \t]+(?=@(?:param|returns?|throws|see|default|example|remarks|inheritdoc)\b)/i, '\n * ') : part)
				.replace(INLINE_TAGS, (_, before: string) => `${before}\n * `))
		.join('');
}

/**
 * Parses a JSDoc comment. The tags in the code blocks are a part of the code, which is why the text of the
 * comment is parsed here, instead of using the nodes of TypeScript, which has them as tags.
 */
export function parseComment(source: string): DocComment {
	const lines = splitInlineTags(source)
		.replace(/^\/\*\*/, '')
		.replace(/\*\/$/, '')
		.split(/\r?\n/)
		.map((line, index) => index === 0 ? line.trimStart() : line.replace(/^\s*\* ?/, ''));

	const blocks: Array<{ name: string; lines: string[] }> = [{ name: '', lines: [] }];
	let fence: string | undefined;
	for (const line of lines) {
		const mark = /^\s*(```+|~~~+)/.exec(line)?.[1];
		const tag = fence ? null : /^\s*@([A-Za-z]+)(?=\s|$)\s?(.*)$/.exec(line);
		if (mark) {
			fence = !fence ? mark : line.trim().startsWith(fence) ? undefined : fence;
		}
		if (tag) {
			blocks.push({ name: tag[1], lines: [tag[2]] });
			const opened = /^\s*(```+|~~~+)/.exec(tag[2])?.[1];
			if (opened && !tag[2].trim().slice(opened.length).includes(opened)) {
				fence = opened;
			}
		} else {
			blocks[blocks.length - 1].lines.push(line);
		}
	}

	const textOf = (block: { lines: string[] }): string => block.lines.map((x) => x.trimEnd()).join('\n').trim();

	return {
		summary: textOf(blocks[0]),
		tags: blocks.slice(1).map((block) => {
			const text = textOf(block);
			if (!PARAM_TAGS.has(block.name.toLowerCase())) {
				// the type of e.g. @returns {string} is known from the code
				return { name: block.name, text: TYPED_TAGS.has(block.name.toLowerCase()) ? text.replace(/^\{(?!@)[^}]*\}\s*/, '') : text };
			}
			// @param {type} [name=default] - description
			const match = /^(?:\{[^}]*\}\s*)?\[?([\w$.]+)(?:=[^\]]*)?\]?\s*(?:-\s*)?([\s\S]*)$/.exec(text);
			return match ? { name: block.name, param: match[1], text: match[2].trim() } : { name: block.name, text };
		}),
	};
}

/** Gets the first tag with one of the names, ignoring the letter case. */
export function findTag(comment: DocComment | undefined, ...names: string[]): CommentTag | undefined {
	return comment?.tags.find((tag) => names.includes(tag.name.toLowerCase()));
}

/** Gets the description of a parameter or type parameter. */
export function paramText(comment: DocComment | undefined, param: string, ...names: string[]): string | undefined {
	return comment?.tags.find((tag) => tag.param === param && names.includes(tag.name.toLowerCase()))?.text || undefined;
}

/** Replaces the inline links, e.g. `{@link Foo.bar | text}`, outside of the code. */
export function replaceInlineLinks(text: string, replace: (target: string, label: string | undefined) => string): string {
	return text
		.split(/(^[ \t]*```[\s\S]*?^[ \t]*```|`[^`\n]*`)/m)
		.map((part, index) => index % 2 ? part : part.replace(/\{@link(?:code|plain)?\s+([^\s}|]+)\s*\|?\s*([^}]*)\}/g,
			(_, target: string, label: string) => replace(target, label.trim() || undefined)))
		.join('');
}
