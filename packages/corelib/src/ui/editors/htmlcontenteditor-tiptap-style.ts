import { sanitizeHtml } from "../../base";
import type { TiptapModule } from "./htmlcontenteditor-tiptap";

/*
 * A content security policy without unsafe-inline styles blocks the style attributes of any HTML that is parsed, also in
 * a detached document, and logs an error for each one. Setting the style of an element by script is allowed. So style
 * attributes have another name while the HTML is parsed, and tiptap gets them as the style of the elements.
 */
const hiddenStyleAttr = "data-s-hidden-style";

function renameAttribute(html: string, from: RegExp, to: string): string {
    // only in the tags, and not in the quoted values of other attributes
    return !html ? html : html.replace(/<[a-z](?:[^>"']|"[^"]*"|'[^']*')*>/gi, tag =>
        tag.replace(from, match => /^["']/.test(match) ? match : to));
}

/** Renames the style attributes in the HTML, so that they are not blocked when it is parsed. */
export function hideStyleAttributes(html: string): string {
    return renameAttribute(html, /"[^"]*"|'[^']*'|(?<=[\s"'])style(?=\s*=)/gi, hiddenStyleAttr);
}

/** Gives the attributes renamed by {@link hideStyleAttributes} their name back. */
export function showStyleAttributes(html: string): string {
    return renameAttribute(html, /"[^"]*"|'[^']*'|(?<=[\s"'])data-s-hidden-style(?=\s*=)/gi, "style");
}

/** Sanitizes the HTML without style attributes being blocked while the sanitizer parses it. */
export function sanitizeHtmlWithStyles(html: string): string {
    return showStyleAttributes(sanitizeHtml(hideStyleAttributes(html)));
}

/**
 * Creates a tiptap extension that sets the style of the elements from the attributes renamed by
 * {@link hideStyleAttributes}, before other extensions read them. It is a mark as only nodes and marks can have parse
 * rules, but its rule never matches, so it is never in the content.
 * @returns The extension, or null if the module does not have the Mark class of tiptap.
 */
export function createTiptapStyleReader(tiptap: TiptapModule): any {
    return tiptap.Mark?.create?.({
        name: "hiddenStyleReader",
        parseHTML: () => [{
            tag: `[${hiddenStyleAttr}]`,
            priority: 1000,
            getAttrs: (element: HTMLElement) => {
                element.style.cssText = element.getAttribute(hiddenStyleAttr);
                element.removeAttribute(hiddenStyleAttr);
                return false;
            }
        }]
    }) ?? null;
}
