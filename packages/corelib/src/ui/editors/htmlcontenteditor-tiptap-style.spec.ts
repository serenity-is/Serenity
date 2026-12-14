import { describe, expect, it, vi } from "vitest";
import { createTiptapStyleReader, hideStyleAttributes, sanitizeHtmlWithStyles, showStyleAttributes } from "./htmlcontenteditor-tiptap-style";

const hidden = "data-s-hidden-style";

describe("hideStyleAttributes", () => {
    it("renames the style attributes, and showStyleAttributes gives their name back", () => {
        for (const [html, expected] of [
            [`<p style="text-align: center">a</p>`, `<p ${hidden}="text-align: center">a</p>`],
            [`<p class='x' style='color: red'>a</p>`, `<p class='x' ${hidden}='color: red'>a</p>`],
            [`<p class="x"style="a:b"><br style = "c:d"/></p>`, `<p class="x"${hidden}="a:b"><br ${hidden} = "c:d"/></p>`],
            [`<p\nstyle="a:b">a</p>`, `<p\n${hidden}="a:b">a</p>`]
        ]) {
            expect(hideStyleAttributes(html)).toBe(expected);
            expect(showStyleAttributes(expected)).toBe(html);
        }
        expect(hideStyleAttributes(`<p STYLE="a:b">a</p>`)).toBe(`<p ${hidden}="a:b">a</p>`);
    });

    it("leaves texts, and the values and names of other attributes as they are", () => {
        for (const html of [
            `<p>set style="color: red" in <code>&lt;p style="x"&gt;</code></p>`,
            `<a title='a style="x"' href="/?a=1 style=2" data-style="y">1 < 2 style="z"</a>`,
            `plain text`, ``, null
        ])
            expect(hideStyleAttributes(html)).toBe(html);
    });
});

describe("sanitizeHtmlWithStyles", () => {
    it("sanitizes without the parser seeing a style attribute", () => {
        const parse = vi.spyOn(DOMParser.prototype, "parseFromString");
        try {
            expect(sanitizeHtmlWithStyles(`<p style="text-align: center" onclick="x()">a<script>b</script></p>`))
                .toBe(`<p style="text-align: center">a</p>`);
            expect(parse).toHaveBeenCalled();
            expect(parse.mock.calls.some(x => / style=/.test(x[0] as string))).toBe(false);
        }
        finally {
            parse.mockRestore();
        }
    });
});

describe("createTiptapStyleReader", () => {
    it("sets the style of an element from its renamed attribute, and leaves it to the other rules", () => {
        const [rule] = createTiptapStyleReader({ Editor: {}, Mark: { create: (x: any) => x } }).parseHTML();
        const div = document.createElement("div");
        div.innerHTML = hideStyleAttributes(`<p style="text-align: center; color: red">a</p>`);
        const p = div.querySelector<HTMLElement>(rule.tag);
        expect(p.style.textAlign).toBe("");
        expect(rule.getAttrs(p)).toBe(false);
        expect(p.style.textAlign).toBe("center");
        expect(p.style.color).toBe("red");
        expect(p.hasAttribute(hidden)).toBe(false);
    });

    it("returns null for a module without the Mark class", () => {
        expect(createTiptapStyleReader({ Editor: {} })).toBeNull();
    });
});
