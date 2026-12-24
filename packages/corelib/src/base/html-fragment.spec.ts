import { gridDefaults } from "@serenity-is/sleekgrid";
import { describe, expect, it, vi } from "vitest";
import { sanitizeHtmlToFragment } from "./html-fragment";

function toDiv(html: string) {
    const div = document.createElement("div");
    div.append(sanitizeHtmlToFragment(html));
    return div;
}

describe("sanitizeHtmlToFragment", () => {
    it("returns an empty fragment without a value, and texts as they are", () => {
        expect(sanitizeHtmlToFragment(null).childNodes.length).toBe(0);
        expect(sanitizeHtmlToFragment("").childNodes.length).toBe(0);
        expect(toDiv(" plain  text ").textContent).toBe(" plain  text ");
        expect(toDiv("a & b").textContent).toBe("a & b");
        expect(toDiv(`1 < 2, set style="color: red"`).textContent).toBe(`1 < 2, set style="color: red"`);
    });

    it("keeps the formatting and links, and removes what is not safe", () => {
        expect(toDiv(`<p class="x" onclick="a()">a <b>b</b><script>c</script></p><iframe src="/x"></iframe><img src="/a.png" onerror="x()">`).innerHTML)
            .toBe(`<p class="x">a <b>b</b></p><img src="/a.png">`);
        const links = toDiv(`<a href="/a" target="_blank">a</a><a href="javascript:x()">b</a>`).querySelectorAll("a");
        expect(links[0].getAttribute("href")).toBe("/a");
        expect(links[0].rel).toBe("noopener noreferrer");
        expect(links[1].hasAttribute("href")).toBe(false);
    });

    it("removes forms and keeps their content, as DOMPurify allows them", () => {
        const sanitizer = gridDefaults.sanitizer;
        gridDefaults.sanitizer = html => html;
        try {
            // the parser puts the second form into the first one, as the end tag in the div is ignored for it
            const div = toDiv(`<p>a</p><form action="https://example.com/" method="post"><b>b</b><input name="c">` +
                `<div></form><form action="https://example.com/"><i>d</i></form></div><p>e</p>`);
            expect(div.querySelector("form")).toBeNull();
            expect(div.textContent).toBe("abde");
            expect(div.innerHTML).toBe(`<p>a</p><b>b</b><input name="c"><div><i>d</i></div><p>e</p>`);
        }
        finally {
            gridDefaults.sanitizer = sanitizer;
        }
    });

    it("sets the styles by script, so that no style is parsed", () => {
        const parse = vi.spyOn(DOMParser.prototype, "parseFromString");
        try {
            const p = toDiv(`<style>p { color: red }</style><p style="text-align: center; color: red">a</p>`).firstElementChild as HTMLElement;
            expect(p.tagName).toBe("P");
            expect(p.style.textAlign).toBe("center");
            expect(p.style.color).toBe("red");
            expect(p.getAttributeNames()).toEqual(["style"]);
            expect(parse).toHaveBeenCalledTimes(2);
            expect(parse.mock.calls.some(x => /<style| style=/.test(x[0] as string))).toBe(false);
        }
        finally {
            parse.mockRestore();
        }
    });

    it("removes style elements, and not their text in attributes and comments", () => {
        expect(toDiv(`<p title="Use <style> here">a</p><p>b</p>`).textContent).toBe("ab");
        expect(toDiv(`<p title='</style>'>a</p><STYLE media=">">p { color: red }</STYLE ><p>b</p>`).textContent).toBe("ab");
        expect(toDiv(`a<!-- <style> --><b>b</b>`).textContent).toBe("ab");
        expect(toDiv(`a<style>b { color: red }`).textContent).toBe("a");
        expect(toDiv(`<sty<style></style>le>b { color: red }</style>a`).querySelector("style")).toBeNull();
        expect(toDiv(`a<!--><style>b { color: red }</style>c`).textContent).toBe("ac");
    });

    it("takes linear time on tags and comments that are not closed", () => {
        const started = Date.now();
        for (const part of ["<!--", "<a", "\"<a\"", "'<a'"])
            sanitizeHtmlToFragment(part.repeat(50000));
        expect(Date.now() - started).toBeLessThan(5000);
    });

    it("leaves out the attributes that open a popover or a dialog over the page", () => {
        const sanitizer = vi.fn((html: string) => html);
        vi.stubGlobal("DOMPurify", { sanitize: sanitizer });
        try {
            expect(toDiv(`<button class="btn" popovertarget="x" popovertargetaction="show">a</button><div id="x" popover="manual">b</div>`).innerHTML)
                .toBe(`<button class="btn">a</button><div id="x">b</div>`);
            expect(toDiv(`<button commandfor="x" command="show-modal">a</button><dialog id="x">b</dialog>`).innerHTML)
                .toBe(`<button>a</button><dialog id="x">b</dialog>`);
            expect(sanitizer).toHaveBeenCalledTimes(2);
        }
        finally {
            vi.unstubAllGlobals();
        }
    });

    it("leaves out the styles that could put the content over the page", () => {
        const style = (css: string, attr = " style") => (toDiv(`<p${attr}="${css}">a</p>`).firstElementChild as HTMLElement).style;
        for (const css of ["position: fixed; top: 0; z-index: 9", "transform: scale(9)", "opacity: 0", "margin-top: -500px",
            "margin-left: calc(1px - 500px)", "text-indent: -300px", "text-indent: calc(1px - 300px)", "letter-spacing: -50px",
            "word-spacing: -5em", "text-shadow: 300px 0 red", "background-image: url(/x.png)", "border-image-source: url(/x.png)", "--x: 1"])
            expect(style(css).length).toBe(0);

        const kept = style("position: fixed; margin-left: 10px; padding-top: 5px; text-indent: -18px; font-size: 12px");
        expect([kept.position, kept.marginLeft, kept.paddingTop, kept.textIndent, kept.fontSize])
            .toEqual(["", "10px", "5px", "-18px", "12px"]);

        expect(style("text-indent: -0.25in").textIndent).toBe("-0.25in");
        expect(style("letter-spacing: -0.5px").letterSpacing).toBe("-0.5px");

        // a style attribute after a slash is one for the browser too
        const other = style("position: fixed; color: red", "/style");
        expect([other.position, other.color]).toEqual(["", "red"]);
    });
});
