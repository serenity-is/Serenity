/*
 * Finds the tags in HTML with a loop instead of regular expressions, so that it takes linear time on any input. A regular
 * expression that matches tags tries again from each "<" when a tag or comment is not closed, which is quadratic. The loop
 * follows the tokenizer of the HTML standard closely enough to find the tags that a browser finds: quotes only delimit
 * attribute values, comments and the content of elements like style and textarea have no tags in them.
 */

/** A start or end tag that {@link findHtmlTags} found. */
export interface HtmlTag {
    /** The index of its "<". */
    start: number;
    /** The index after its ">", or the length of the HTML when the tag is not closed. */
    end: number;
    /** The tag name, in lower case. */
    name: string;
    /** True for an end tag, e.g. `</p>`. */
    isEnd: boolean;
    /** The start and end index of each attribute name. */
    attributes: [start: number, end: number][];
}

/** The elements whose content is text up to their end tag. */
const textElements = new Set(["iframe", "noembed", "noframes", "plaintext", "script", "style", "textarea", "title", "xmp"]);

function isSpace(c: string): boolean {
    return c === " " || c === "\n" || c === "\t" || c === "\r" || c === "\f";
}

function isLetter(c: string): boolean {
    return (c >= "a" && c <= "z") || (c >= "A" && c <= "Z");
}

function endOf(html: string, text: string, from: number): number {
    const index = html.indexOf(text, from);
    return index < 0 ? html.length : index + text.length;
}

function commentEnd(html: string, start: number): number {
    // "<!-->" and "<!--->" are whole comments, the others end with "-->" or "--!>"
    let i = start + 4;
    if (html.startsWith(">", i))
        return i + 1;
    if (html.startsWith("->", i))
        return i + 2;
    while ((i = html.indexOf("--", i)) >= 0) {
        if (html.startsWith(">", i + 2))
            return i + 3;
        if (html.startsWith("!>", i + 2))
            return i + 4;
        i++;
    }
    return html.length;
}

function scanTag(html: string, start: number): HtmlTag {
    const length = html.length;
    const isEnd = html.charAt(start + 1) === "/";
    let i = start + (isEnd ? 2 : 1);
    const nameStart = i;
    while (i < length && !isSpace(html[i]) && html[i] !== "/" && html[i] !== ">")
        i++;

    const tag: HtmlTag = { start, end: length, name: html.substring(nameStart, i).toLowerCase(), isEnd, attributes: [] };
    while (i < length) {
        const c = html[i];
        if (c === ">") {
            tag.end = i + 1;
            break;
        }

        if (isSpace(c) || c === "/") {
            i++;
            continue;
        }

        // the first character of a name can be "=", e.g. in <p =a>
        const attrStart = i++;
        while (i < length && !isSpace(html[i]) && html[i] !== "/" && html[i] !== ">" && html[i] !== "=")
            i++;
        tag.attributes.push([attrStart, i]);

        let next = i;
        while (next < length && isSpace(html[next]))
            next++;
        if (html[next] !== "=")
            continue;

        i = next + 1;
        while (i < length && isSpace(html[i]))
            i++;
        const quote = html[i];
        if (quote === "\"" || quote === "'")
            i = endOf(html, quote, i + 1);
        else {
            while (i < length && !isSpace(html[i]) && html[i] !== ">")
                i++;
        }
    }

    return tag;
}

function textElementEnd(html: string, name: string, from: number): number {
    if (name === "plaintext")
        return html.length;

    for (let i = html.indexOf("</", from); i >= 0; i = html.indexOf("</", i + 2)) {
        const after = html.charAt(i + 2 + name.length);
        if (html.substring(i + 2, i + 2 + name.length).toLowerCase() === name && (isSpace(after) || after === "/" || after === ">"))
            return i;
    }
    return html.length;
}

/**
 * Finds the start and end tags in HTML, in their order, leaving out the ones in comments, in attribute values and in the
 * content of elements like style or textarea. The content of such an element ends at the next tag, its end tag, if any.
 * @param html - The HTML markup, which can be unsafe or broken.
 */
export function findHtmlTags(html: string): HtmlTag[] {
    const tags: HtmlTag[] = [];
    if (!html)
        return tags;

    const length = html.length;
    let i = html.indexOf("<");
    while (i >= 0 && i < length) {
        const next = html.charAt(i + 1);
        if (isLetter(next) || (next === "/" && isLetter(html.charAt(i + 2)))) {
            const tag = scanTag(html, i);
            tags.push(tag);
            i = !tag.isEnd && textElements.has(tag.name) ? textElementEnd(html, tag.name, tag.end) : tag.end;
        }
        else if (html.startsWith("<!--", i))
            i = commentEnd(html, i);
        else if (next === "!" || next === "?" || next === "/")
            // a doctype, or another kind of tag the browser takes as a comment, e.g. <?xml ...> or </ p>
            i = endOf(html, ">", i + 2);
        else
            i++;

        i = html.indexOf("<", i);
    }

    return tags;
}
