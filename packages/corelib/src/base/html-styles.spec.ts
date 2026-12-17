import { describe, expect, it } from "vitest";
import { hideStyleAttributes, showStyleAttributes } from "./html-styles";

const hidden = "data-s-hidden-style";

describe("hideStyleAttributes", () => {
    it("renames the style attributes, and showStyleAttributes gives their name back", () => {
        for (const [html, expected] of [
            [`<p style="text-align: center">a</p>`, `<p ${hidden}="text-align: center">a</p>`],
            [`<p class='x' style='color: red'>a</p>`, `<p class='x' ${hidden}='color: red'>a</p>`],
            [`<p class="x"style="a:b"><br style = "c:d"/></p>`, `<p class="x"${hidden}="a:b"><br ${hidden} = "c:d"/></p>`],
            [`<p\nstyle="a:b">a</p>`, `<p\n${hidden}="a:b">a</p>`],
            [`<p/style=a:b>a</p><p title=x style=c:d>`, `<p/${hidden}=a:b>a</p><p title=x ${hidden}=c:d>`],
            [`<p class="a`, `<p class="a`]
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
            `<textarea><p style="x"></textarea><!-- <p style="y"> --><p data-s-hidden-style-x="z">`,
            `plain text`, ``, null
        ])
            expect(hideStyleAttributes(html)).toBe(html);
    });
});
