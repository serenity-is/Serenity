import { describe, expect, it } from "vitest";
import { findHtmlTags } from "./html-tags";

function tags(html: string) {
    return findHtmlTags(html).map(x => (x.isEnd ? "/" : "") + x.name + x.attributes.map(([s, e]) => " " + html.substring(s, e)).join(""));
}

describe("findHtmlTags", () => {
    it("finds start and end tags with their attribute names", () => {
        expect(tags(`<p class="a" style='b'>x<br/><IMG SRC=a.png alt=b>y</p>`)).toEqual(["p class style", "br", "img SRC alt", "/p"]);
        expect(tags(`<p class="x"style="a"><br style = "c"/><a/style=d></a>`)).toEqual(["p class style", "br style", "a style", "/a"]);
        expect(tags(`<p hidden title=a"b data-x='>'>`)).toEqual(["p hidden title data-x"]);
        expect(findHtmlTags(`a<p>`)[0]).toMatchObject({ start: 1, end: 4, name: "p", isEnd: false });
        expect(findHtmlTags(null)).toEqual([]);
        expect(findHtmlTags("")).toEqual([]);
    });

    it("leaves out the tags in texts, attribute values and comments", () => {
        expect(tags(`1 < 2 <3 a<-b`)).toEqual([]);
        expect(tags(`<a title="<b>" href='<i>'>`)).toEqual(["a title href"]);
        expect(tags(`<!-- <a> --><b><!--><i><!---><u><!-- --!><s>`)).toEqual(["b", "i", "u", "s"]);
        expect(tags(`<!doctype html><?xml <a>?><b></ c><i></>`)).toEqual(["b", "i"]);
    });

    it("leaves out the tags in the content of elements like style and textarea", () => {
        expect(tags(`<style><a></STYLE ><b><textarea><i></textarea2></textarea><u>`)).toEqual(["style", "/style", "b", "textarea", "/textarea", "u"]);
        expect(tags(`<title><a>`)).toEqual(["title"]);
        expect(tags(`<sty<style></style>le>`)).toEqual(["sty<style", "/style"]);
    });

    it("ends the tags that are not closed at the end of the HTML", () => {
        expect(findHtmlTags(`<p class="a`)[0]).toMatchObject({ end: 11, name: "p" });
        expect(findHtmlTags(`x<p title=a`)[0]).toMatchObject({ end: 11 });
        expect(tags(`<!-- <a>`)).toEqual([]);
    });

    it("takes linear time on tags and comments that are not closed", () => {
        // compared with a smaller size, as a busy computer is slow with both. The best of three is not of a moment it was busy in
        const time = (count: number) => Math.min(...[1, 2, 3].map(() => {
            const started = performance.now();
            for (const part of ["<a", "<!--", "\"<a\"", "'<a'", "<a \"", "<a '", "<a b=", "</a", "<style>"])
                findHtmlTags(part.repeat(count));
            return performance.now() - started;
        }));
        // 32 times the size takes about 1000 times as long if it isn't linear, so there is room for a computer that gets busy
        // between the two, e.g. as other tests run at the same time
        expect(time(80000)).toBeLessThan(300 * Math.max(time(2500), 1));
    });
});
