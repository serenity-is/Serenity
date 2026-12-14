import { describe, expect, it, vi } from "vitest";
import { hideStyleAttributes } from "../../base/html-styles";
import { createTiptapStyleReader, sanitizeHtmlWithStyles } from "./htmlcontenteditor-tiptap-style";

const hidden = "data-s-hidden-style";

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
