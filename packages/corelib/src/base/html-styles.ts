/*
 * A content security policy without unsafe-inline styles blocks the style attributes of any HTML that is parsed, also in
 * a detached document, and logs an error for each one. Setting the style of an element by script is allowed. So style
 * attributes have another name while the HTML is parsed, and they are set as the style of the elements after that.
 */

/** The name that style attributes have while the HTML is parsed. */
export const hiddenStyleAttr = "data-s-hidden-style";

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
