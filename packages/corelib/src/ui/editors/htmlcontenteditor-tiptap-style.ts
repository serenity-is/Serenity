import { sanitizeHtml } from "../../base";
import { hiddenStyleAttr, hideStyleAttributes, showStyleAttributes } from "../../base/html-styles";
import type { TiptapModule } from "./htmlcontenteditor-tiptap";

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
