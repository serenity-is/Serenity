import { sanitizeHtml } from "./html";
import { hiddenStyleAttr, hideStyleAttributes } from "./html-styles";
import { findHtmlTags } from "./html-tags";

/** The styles of formatted text. Others, e.g. position, could put the content over the rest of the page. */
const allowedStyles = new RegExp("^(?:" + [
    "color|background-color|direction|display|float|clear|vertical-align|table-layout|caption-side",
    "(?:min-|max-)?(?:width|height)|(?:line|tab)-(?:height|size)|(?:letter|word)-spacing",
    "word-break|overflow-wrap|white-space(?:-collapse)?|list-style-(?:type|position)",
    "(?:font|margin|padding)(?:-.+)?|text-(?!shadow).+|border(?:-(?!image).+)?"
].join("|") + ")$");

/** The values of the styles that could move the content out of its place, e.g. with a large negative margin. */
const allowedValues: [name: RegExp, value: RegExp][] = [
    [/^margin/, /^(?:auto|[\d.]+[a-z%]*)$/],
    // negative ones are for hanging indents, e.g. in the lists of Word
    [/^text-indent$/, /^(?:[\d.]+[a-z%]*|-\d{1,2}(?:\.\d+)?(?:px|pt)|-[01](?:\.\d+)?(?:em|rem|cm|in))$/],
    [/^(?:letter|word)-spacing$/, /^(?:normal|[\d.]+[a-z%]*|-[0-2](?:\.\d+)?(?:px|pt)|-0\.0\d*(?:em|rem))$/]
];

/** The attributes that open an element above the rest of the page, where the styles of its container don't apply. */
const topLayerAttrs = ["popover", "popovertarget", "popovertargetaction", "command", "commandfor"];

function applyAllowedStyles(element: HTMLElement, css: string): void {
    const source = document.createElement("span").style;
    source.cssText = css;
    for (const name of Array.from(source)) {
        const value = source.getPropertyValue(name);
        if (value && allowedStyles.test(name) && allowedValues.every(x => !x[0].test(name) || x[1].test(value)))
            element.style.setProperty(name, value);
    }
}

/** Removes the style elements with their content, but not their text in attributes or comments. */
function removeStyleElements(html: string): string {
    let result = "", last = 0, styleStart = -1;
    for (const tag of findHtmlTags(html)) {
        if (styleStart >= 0) {
            // the content of a style element has no tags, so this is its end tag
            result += html.substring(last, styleStart);
            last = tag.end;
            styleStart = -1;
        }
        else if (!tag.isEnd && tag.name === "style")
            styleStart = tag.start;
    }

    if (styleStart >= 0) {
        result += html.substring(last, styleStart);
        last = html.length;
    }
    return result + html.substring(last);
}

/**
 * Sanitizes an HTML string with {@link sanitizeHtml}, and returns its content as a fragment that can be appended to the
 * page, returned from a formatter, or used as a child in JSX. Use it to show HTML written by users, e.g. with an HTML editor.
 *
 * Unlike setting the result of `sanitizeHtml` as `innerHTML`, inline styles also work under a content security policy that
 * blocks them, and don't log errors, as they are set by script. Only the styles of formatted text are kept, e.g. colors,
 * alignment, fonts, margins and borders, but not `position`. The content of `style` elements is removed, `form` elements
 * are replaced with their content, and the attributes that open a popover or a dialog are removed. Wide content can still
 * overflow, so set `overflow` for its container where that matters. Classes are kept, so also set `contain: paint` for the
 * container of HTML written by users, as a class of the page, e.g. `position-fixed`, could put the content over the rest of it.
 * @param dirtyHtml - Untrusted HTML markup. The fragment is empty if it is null or empty.
 * @returns A new fragment. Like any other fragment, it is empty after it is appended to an element.
 */
export function sanitizeHtmlToFragment(dirtyHtml: string): DocumentFragment {
    const fragment = document.createDocumentFragment();
    if (!dirtyHtml)
        return fragment;

    // the content security policy blocks style elements as well, when the sanitizer parses them
    const html = sanitizeHtml(hideStyleAttributes(removeStyleElements(dirtyHtml)));

    // spaces at the start are ignored before the body tag
    const body = new DOMParser().parseFromString("<body>" + html, "text/html").body;
    body.querySelectorAll("style, link").forEach(x => x.remove());
    // a form has no use in a content
    body.querySelectorAll("form").forEach(x => x.replaceWith(...Array.from(x.childNodes)));
    fragment.append(...Array.from(body.childNodes));

    // the ones that still have the name style are here for the sites without such a policy
    fragment.querySelectorAll<HTMLElement>(`[${hiddenStyleAttr}], [style]`).forEach(element => {
        const css = element.getAttribute(hiddenStyleAttr) ?? element.getAttribute("style");
        element.removeAttribute(hiddenStyleAttr);
        element.removeAttribute("style");
        applyAllowedStyles(element, css);
    });

    fragment.querySelectorAll(topLayerAttrs.map(x => `[${x}]`).join()).forEach(element =>
        topLayerAttrs.forEach(x => element.removeAttribute(x)));

    fragment.querySelectorAll("a[target]").forEach(link => link.setAttribute("rel", "noopener noreferrer"));
    return fragment;
}
