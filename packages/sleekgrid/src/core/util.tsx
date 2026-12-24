import type { SignalOrValue } from "@serenity-is/domwise";

/**
 * Adds one or more CSS classes to an element, supporting space-separated lists.
 * @param el - Target element.
 * @param cls - Class name or space-separated class list to add. No-op when empty/null.
 */
export function addCssClass(el: Element, cls: string): void {
    if (cls == null || !cls.length)
        return;

    if (cls.indexOf(' ') >= 0) {
        const arr = cls.split(' ').map(x => x.trim()).filter(x => x.length);
        for (const a of arr)
            el.classList.add(a);
    }
    else
        el.classList.add(cls);
}

const esc: Record<string, string> = {
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": "&apos;",
    '&': '&amp;',
}

function escFunc(a: string) {
    return esc[a];
}

/**
 * Escapes a value for safe insertion as HTML when `enableHtmlRendering` is `true`.
 * When called as `ctx.escape()` (without arguments) inside a formatter, uses `this.value`.
 * When `this.enableHtmlRendering === false`, the value is returned as a plain string without escaping.
 * @param s - Value to escape; when omitted and called with a `FormatterContext` as `this`, escapes `this.value`.
 * @returns HTML-escaped string (or plain string when HTML rendering is disabled).
 */
export function escapeHtml(s: any): string {
    if (!arguments.length && this && this !== globalThis) {
        s = this.value;
    }

    if (s == null)
        return '';

    if (typeof s !== "string")
        s = "" + s;

    if (this && this !== globalThis && this.enableHtmlRendering === false)
        return s;

    return s.replace(/[<>"'&]/g, escFunc);
}

const maybeHtmlRegex = /<|>|&|"|'/;

/**
 * Lightweight HTML sanitizer using `DOMParser`. Strips scripts, iframes, SVG animations,
 * event handlers and dangerous URL protocols; falls back to {@link escapeHtml} when `DOMParser` is unavailable.
 * Prefer the grid's injected `sanitizer` (DOMPurify when present) for production; this is a safe default.
 * @param dirtyHtml - Raw HTML string to sanitize.
 * @returns Sanitized HTML string safe to assign to `innerHTML`.
 */
export function basicDOMSanitizer(dirtyHtml: string): string {
    if (!dirtyHtml) {
        return "";
    }

    // Fast path: if the input contains no HTML tags or entities, it's safe to return as-is
    // This avoids the expensive DOMParser overhead for simple text content
    if (!maybeHtmlRegex.test(dirtyHtml)) {
        return dirtyHtml;
    }

    // Check if DOMParser is available (should be in all modern browsers)
    if (typeof DOMParser === 'undefined') {
        // Fallback to basic escaping if DOMParser is not available
        return escapeHtml(dirtyHtml);
    }

    // Pattern for safe URLs - blocks dangerous protocols while allowing safe ones
    // Based on Bootstrap's implementation but extended to block more dangerous protocols
    const SAFE_URL_PATTERN = /^(?!javascript:|data:|vbscript:)(?:[a-z0-9+.-]+:|[^&:/?#]*(?:[/?#]|$))/i;

    // Elements that are removed with their content: the ones that run or load something, inputs, the ones that change the page
    // around them (base, link, meta, style), SVG animations, which can set the address of a link after it is checked, and
    // the ones whose content can be read differently when the result is parsed again
    const UNSAFE_ELEMENT_PATTERN = /^(?:script|i?frame|frameset|object|embed|applet|form|input|button|textarea|select|style|link|base|meta|title|template|noscript|noembed|noframes|xmp|plaintext|set|animate[a-z]*)$/i;

    try {
        // Use DOMParser for safer HTML parsing than innerHTML
        const parser = new DOMParser();
        const doc = parser.parseFromString(dirtyHtml, 'text/html');
        const body = doc.body || (typeof document !== 'undefined' ? document.createElement('body') : null);

        if (!body) {
            return escapeHtml(dirtyHtml);
        }

        // For HTML fragments, DOMParser might put content in different places
        // If body is empty but we have content, it might be in the document root
        let targetElement = body;
        if (body.innerHTML.trim() === '' && doc.documentElement && doc.documentElement.innerHTML.trim()) {
            // Move content from documentElement to body for consistent processing
            body.innerHTML = doc.documentElement.innerHTML;
        }

        // If body is still empty after moving content, the target might be documentElement
        if (body.innerHTML.trim() === '' && doc.documentElement) {
            targetElement = doc.documentElement;
        }

        // Remove potentially dangerous elements completely
        targetElement.querySelectorAll('*').forEach(el => {
            if (!UNSAFE_ELEMENT_PATTERN.test(el.localName))
                return;

            // the title of an SVG picture is its tooltip, so only its text is kept
            if (el.localName === 'title' && el.namespaceURI === 'http://www.w3.org/2000/svg')
                el.textContent = el.textContent;
            else
                el.remove();
        });

        // Remove dangerous attributes from remaining elements
        const allElements = targetElement.querySelectorAll('*');
        allElements.forEach(el => {
            const element = el as HTMLElement;
            // Remove event handler attributes and dangerous href/src values
            Array.from(element.attributes).forEach(attr => {
                const name = attr.name.toLowerCase();
                const value = attr.value;

                // Remove all event handlers
                if (name.startsWith('on')) {
                    element.removeAttribute(attr.name);
                    return;
                }

                // Validate href/src/xlink:href attributes with safe URL pattern
                if (['href', 'src', 'xlink:href'].indexOf(name) >= 0) {
                    if (!SAFE_URL_PATTERN.test(value)) {
                        element.removeAttribute(attr.name);
                        return;
                    }
                }

                // Remove any attribute containing javascript anywhere in its value. Browsers ignore tabs and line breaks in URLs
                if (value.replace(/[\t\n\r]/g, '').toLowerCase().indexOf('javascript') >= 0) {
                    element.removeAttribute(attr.name);
                }
            });
        });

        return targetElement.innerHTML;
    } catch (e) {
        // In case of any parsing error, fall back to basic escaping
        return escapeHtml(dirtyHtml);
    }
}

/**
 * Disables text selection on the target element.
 * @param target - Element to make unselectable.
 */
export function disableSelection(target: HTMLElement): void {
    if (target) {
        target.style.userSelect = "none";
        target.addEventListener('selectstart', () => false);
    }
}

/**
 * Removes one or more CSS classes from an element, supporting space-separated lists.
 * @param el - Target element.
 * @param cls - Class name or space-separated class list to remove. No-op when empty/null.
 */
export function removeCssClass(el: Element, cls: string): void {
    if (cls == null || !cls.length)
        return;

    if (cls.indexOf(' ') >= 0) {
        const arr = cls.split(' ').map(x => x.trim()).filter(x => x.length);
        for (const a of arr)
            el.classList.remove(a);
    }
    else
        el.classList.remove(cls);
}

/**
 * Parses a CSS pixel string (e.g. `"20px"`) into a number, returning `0` for non-numeric input.
 * @param str - CSS length string to parse.
 * @returns Numeric pixel value or `0` when parsing fails.
 */
export function parsePx(str: string): number {
    const value = parseFloat(str);
    if (isNaN(value))
        return 0;
    return value;
}
