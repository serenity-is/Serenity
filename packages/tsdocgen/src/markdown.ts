/** Escapes the characters of a name that have a meaning in Markdown. */
export function escapeName(name: string): string {
	return name.replace(/[\\<>[\]{}|*_]/g, '\\$&');
}

export function code(text: string): string {
	return text.includes('`') ? `\`\` ${text} \`\`` : `\`${text}\``;
}

/** The anchor that GitHub and the docs site give to a heading. */
export function slug(heading: string): string {
	return heading.toLowerCase().replace(/\\/g, '').replace(/[^\p{L}\p{N}_\- ]/gu, '').trim().replace(/ /g, '-');
}

/** Collects the blocks of a page, which are separated with an empty line. */
export class PageWriter {
	private readonly blocks: string[] = [];

	add(block: string | undefined): void {
		if (block?.trim()) {
			this.blocks.push(block.trim());
		}
	}

	heading(level: number, text: string): void {
		this.blocks.push(`${'#'.repeat(Math.min(level, 6))} ${text}`);
	}

	toString(): string {
		return this.blocks.join('\n\n') + '\n';
	}
}
