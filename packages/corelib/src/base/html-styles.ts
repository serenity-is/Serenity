/*
 * A content security policy without unsafe-inline styles blocks the style attributes of any HTML that is parsed, also in
 * a detached document, and logs an error for each one. Setting the style of an element by script is allowed. So style
 * attributes have another name while the HTML is parsed, and they are set as the style of the elements after that.
 */

import { findHtmlTags } from "./html-tags";

/** The name that style attributes have while the HTML is parsed. */
export const hiddenStyleAttr = "data-s-hidden-style";

function renameAttribute(html: string, from: string, to: string): string {
    // only the attribute names in the tags, and not texts or the values of other attributes
    if (!html)
        return html;

    let result = "", last = 0;
    for (const tag of findHtmlTags(html)) {
        for (const [start, end] of tag.attributes) {
            if (!tag.isEnd && end - start === from.length && html.substring(start, end).toLowerCase() === from) {
                result += html.substring(last, start) + to;
                last = end;
            }
        }
    }
    return result + html.substring(last);
}

/** Renames the style attributes in the HTML, so that they are not blocked when it is parsed. */
export function hideStyleAttributes(html: string): string {
    return renameAttribute(html, "style", hiddenStyleAttr);
}

/** Gives the attributes renamed by {@link hideStyleAttributes} their name back. */
export function showStyleAttributes(html: string): string {
    return renameAttribute(html, hiddenStyleAttr, "style");
}
